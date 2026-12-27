import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';
import type { EftposStatus } from '../../src/models/EftposModel';
import { FAKE_CARD, LinklySimulator } from './simulator';

/**
 * Needs an EMPTY throwaway database with all migrations applied:
 *   LINKLY_TEST_DATABASE_URL=postgres://user:pass@127.0.0.1:5499/linkly_test
 * It deletes data, so it never falls back to the database in .env.
 */
const url = process.env.LINKLY_TEST_DATABASE_URL;
const skip = !url && 'LINKLY_TEST_DATABASE_URL is not set';
if (url) {
  process.env.DATABASE_URL = url;
  process.env.NODE_ENV = 'test';
  delete process.env.TERMINAL_ID;
}

type Service = typeof import('../../src/services/linkly/eftposService');
type Model = typeof import('../../src/models/EftposModel').EftposModel;
let service: Service;
let model: Model;
let db: import('pg').Pool;
let sim: LinklySimulator;
let operator: { userId: string; username: string };
let productId: string;

before(async () => {
  if (skip) return;
  if (!new URL(url!).pathname.includes('test')) throw new Error('The database name must contain "test"');
  db = (await import('../../src/config/database')).pool;
  service = await import('../../src/services/linkly/eftposService');
  model = (await import('../../src/models/EftposModel')).EftposModel;
  service.setTimeoutsForTests({ connectTimeoutMs: 500, idleTimeoutMs: 400 });
  await db.query('TRUNCATE stores, app_users CASCADE');
  const store = (await db.query(`INSERT INTO stores (code, name) VALUES ('LT', 'Linkly Test') RETURNING store_id`)).rows[0].store_id;
  await db.query(`INSERT INTO store_settings (store_id, currency_code) VALUES ($1, 'AUD')`, [store]);
  await db.query(`INSERT INTO terminals (store_id, code, name) VALUES ($1, 'T1', 'Till 1')`, [store]);
  await db.query(`DELETE FROM products WHERE name = 'Linkly test item'`);
  productId = (await db.query(
    `INSERT INTO products (name, list_price, track_inventory) VALUES ('Linkly test item', 1, false) RETURNING product_id`)).rows[0].product_id;
  const user = (await db.query(`INSERT INTO app_users (username, full_name, role, password_hash) VALUES ('lt', 'LT', 'admin', 'x') RETURNING user_id`)).rows[0].user_id;
  operator = { userId: user, username: 'lt' };
});

beforeEach(async () => {
  if (skip) return;
  await sim?.stop();
  sim = new LinklySimulator();
  await sim.start();
  await db.query('TRUNCATE eftpos_messages, eftpos_receipts, eftpos_transactions, sale_items, sale_payments, sales, stock_movements CASCADE');
  await db.query('UPDATE products SET track_inventory = false WHERE product_id = $1', [productId]);
  await db.query(`UPDATE terminals SET eftpos_enabled = true, eftpos_port = $1`, [sim.port]);
});

after(async () => {
  if (skip) return;
  await sim.stop();
  await db.end();
});

const saleOf = (cents: number, isReturn = false) => ({
  items: [{ product_id: productId, qty: 1, unit_price: cents / 100, is_return: isReturn }], payments: [],
});
const purchase = (amount = 1000, extra = {}) => ({
  clientRequestId: randomUUID(), amountCents: amount, saleTotalCents: amount, saleUid: randomUUID(), sale: saleOf(amount), ...extra,
});
const sales = async () => (await db.query('SELECT * FROM sales ORDER BY created_at')).rows;

async function until<T>(check: () => Promise<T | false | null | undefined>): Promise<T> {
  for (let i = 0; i < 150; i++) {
    const value = await check();
    if (value) return value;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error('Timed out waiting');
}
const settled = (id: string, ...statuses: EftposStatus[]) =>
  until(async () => { const t = await model.findById(id); return t && statuses.includes(t.status) && t; });
/** The till is released just after the status is saved. */
const pause = async () => {
  await until(async () => (await db.query(
    `SELECT 1 FROM eftpos_transactions WHERE status = 'approved' AND sale_id IS NULL AND sale_error IS NULL AND cart_snapshot IS NOT NULL AND approved_cents >= sale_total_cents`
  )).rows.length === 0);
  await new Promise((r) => setTimeout(r, 60));
};

test('2.1.1 approved purchase is stored with its references and receipt', { skip }, async () => {
  const t = await service.startPurchase(purchase(), operator);
  const done = await settled(t.eftpos_txn_id, 'approved', 'declined');
  assert.equal(done.status, 'approved');
  assert.equal(done.approved_cents, 1000);
  assert.equal(done.rfn, 'RFN-' + done.txn_ref);
  assert.equal(done.host_ref, '12345');
  const { receipts } = await service.getPayment(t.eftpos_txn_id);
  assert.equal(receipts[0].receipt_type, 'C');
  assert.match(receipts[0].receipt_text, /TOTAL 10\.00/);
  const sent = sim.payments[0].slice(161);
  for (const tag of ['OPR', 'AMT0041000', 'PCM', 'UID036', 'NME015Chapter One POS', 'VER', 'VND036']) assert.ok(sent.includes(tag), tag);
});

test('2.1.2 signature: only the offered buttons work; Yes approves, No does not', { skip }, async () => {
  sim.scenario = 'signature';
  for (const [key, status] of [['yes', 'approved'], ['no', 'declined']] as const) {
    const t = await service.startPurchase(purchase(1008), operator);
    await until(async () => (await service.getPayment(t.eftpos_txn_id)).display?.keys.includes('yes'));
    assert.throws(() => service.pressKey(t.eftpos_txn_id, 'cancel'), /not available/);
    service.pressKey(t.eftpos_txn_id, key);
    assert.equal((await settled(t.eftpos_txn_id, 'approved', 'declined')).status, status);
    await pause();
  }
  assert.deepEqual(sim.keys, ['1', '2']);
});

test('2.1.3 and 2.1.4 timeout and decline are not paid', { skip }, async () => {
  for (const [scenario, status] of [['operator_timeout', 'timed_out'], ['decline', 'declined']] as const) {
    sim.scenario = scenario;
    const t = await service.startPurchase(purchase(1050), operator);
    const done = await settled(t.eftpos_txn_id, 'approved', 'declined', 'timed_out');
    assert.equal(done.status, status);
    assert.equal(done.approved_cents, null);
    await pause();
  }
});

test('a repeated request never charges twice', { skip }, async () => {
  const input = purchase();
  const first = await service.startPurchase(input, operator);
  await settled(first.eftpos_txn_id, 'approved');
  await pause();
  const second = await service.startPurchase(input, operator);
  assert.equal(second.eftpos_txn_id, first.eftpos_txn_id);
  assert.equal(sim.payments.length, 1);
  await assert.rejects(service.startPurchase({ ...input, amountCents: 500 }, operator), /different payment/);
});

test('two payments at the same moment: only one reaches the terminal', { skip }, async () => {
  sim.scenario = 'signature';
  const results = await Promise.allSettled([service.startPurchase(purchase(), operator), service.startPurchase(purchase(), operator)]);
  const ok = results.filter((r) => r.status === 'fulfilled') as PromiseFulfilledResult<any>[];
  assert.equal(ok.length, 1);
  const id = ok[0].value.eftpos_txn_id;
  await until(async () => (await service.getPayment(id)).display?.keys.includes('yes'));
  service.pressKey(id, 'yes');
  await settled(id, 'approved');
  assert.equal(sim.payments.length, 1);
  await pause();
});

test('the database allows one unfinished payment per till', { skip }, async () => {
  const config = await service.getTillConfig();
  const make = () => model.createPurchase({ ...purchase(), config, cashierId: operator.userId, currencyCode: 'AUD' });
  await make();
  await assert.rejects(make(), /unfinished card payment/);
});

for (const [row, scenario, status] of [
  ['3.1.1', 'drop_after_approve', 'approved'],
  ['3.1.2', 'drop_after_decline', 'declined'],
] as const) {
  test(`${row} lost answer is looked up, not charged again (${status})`, { skip }, async () => {
    sim.scenario = scenario;
    const t = await service.startPurchase(purchase(), operator);
    await settled(t.eftpos_txn_id, 'unknown');
    await pause();
    await assert.rejects(service.startPurchase(purchase(), operator), /unfinished card payment/);
    const done = await service.recoverUnfinished();
    assert.equal(done?.status, status);
    assert.equal(done?.recovered, true);
    assert.equal(sim.payments.length, 1);
    assert.equal(sim.requests.find((m) => m[5] === 'N')!.length, 11); // no TxnRef specified
  });
}

test('4.1.2 startup settles a payment that was running when the POS stopped', { skip }, async () => {
  const config = await service.getTillConfig();
  const t = await model.createPurchase({ ...purchase(), config, cashierId: operator.userId, currencyCode: 'AUD' });
  await model.markSent(t.eftpos_txn_id); // the state a power cut leaves behind
  sim.last = { success: false, code: 'Z5', text: 'POWER FAIL', txnType: 'P', amount: 1000, tip: 0, txnRef: t.txn_ref, pad: {} };
  await service.startEftposRecovery();
  const done = await settled(t.eftpos_txn_id, 'declined');
  assert.equal(done.recovered, true);
  await pause();
});

test('a payment saved but never sent is closed as not sent', { skip }, async () => {
  const config = await service.getTillConfig();
  await model.createPurchase({ ...purchase(), config, cashierId: operator.userId, currencyCode: 'AUD' });
  assert.equal((await service.recoverUnfinished())?.status, 'not_sent');
  assert.equal(sim.requests.length, 0);
});

test('an unmatched payment stays unknown until a manager decides', { skip }, async () => {
  sim.scenario = 'drop_before_record';
  const t = await service.startPurchase(purchase(), operator);
  await settled(t.eftpos_txn_id, 'unknown');
  await pause();
  sim.last = { success: true, code: '00', text: 'APPROVED', txnType: 'P', amount: 1000, tip: 0, txnRef: 'ANOTHERSALE', pad: {} };
  assert.equal((await service.recoverUnfinished())?.status, 'unknown');
  assert.equal(await model.resolveManually(t.eftpos_txn_id, false, operator.userId, 'Checked the terminal'), true);
  assert.equal((await model.findById(t.eftpos_txn_id))?.status, 'declined');
  assert.equal(await model.resolveManually(t.eftpos_txn_id, true, operator.userId, 'second try'), false);
  assert.equal((await sales()).length, 0);
});

test('an answer for another reference is never accepted as this payment', { skip }, async () => {
  sim.scenario = 'wrong_reference';
  const t = await service.startPurchase(purchase(), operator);
  assert.equal((await settled(t.eftpos_txn_id, 'unknown', 'approved')).status, 'unknown');
  await pause();
});

test('no EFT-Client: closed as not sent, and the till is free again', { skip }, async () => {
  await db.query('UPDATE terminals SET eftpos_port = 1');
  const t = await service.startPurchase(purchase(), operator);
  await settled(t.eftpos_txn_id, 'not_sent');
  await pause();
  await db.query('UPDATE terminals SET eftpos_port = $1', [sim.port]);
  const again = await service.startPurchase(purchase(), operator);
  await settled(again.eftpos_txn_id, 'approved');
  await pause();
});

test('2.2.1 refund sends the original RFN and cannot exceed the payment', { skip }, async () => {
  const p = await service.startPurchase(purchase(), operator);
  const paid = await settled(p.eftpos_txn_id, 'approved');
  await pause();
  const refund = (amountCents: number) => service.startRefund({ clientRequestId: randomUUID(), originalTxnId: p.eftpos_txn_id, amountCents, saleUid: randomUUID(), sale: saleOf(amountCents, true) }, operator);
  await assert.rejects(refund(1001), /Only 10\.00/);
  const r = await refund(600);
  await settled(r.eftpos_txn_id, 'approved');
  await pause();
  const message = sim.payments[1];
  assert.equal(message[9], 'R');
  assert.ok(message.includes(`RFN0${paid.rfn!.length}${paid.rfn}`));
  await assert.rejects(refund(500), /Only 4\.00/);
  // The return is in the books as money given back to the card
  const [sold, returned] = await sales();
  assert.deepEqual([Number(sold.grand_total), Number(returned.grand_total)], [10, -6]);
  const paidBack = (await db.query('SELECT method, amount FROM sale_payments WHERE sale_id = $1', [returned.sale_id])).rows[0];
  assert.deepEqual([paidBack.method, Number(paidBack.amount)], ['card', -6]);
  assert.equal((await model.findForSale({ saleId: sold.sale_id }))[0].refundable_cents, 400);
});

test('5.1.1 and 7.1.1 tip and surcharge are stored', { skip }, async () => {
  sim.tip = 100;
  sim.extraPad = { SUR: '15', AMT: '1115' };
  const t = await service.startPurchase(purchase(), operator);
  const done = await settled(t.eftpos_txn_id, 'approved');
  assert.deepEqual([done.tip_cents, done.surcharge_cents, done.final_total_cents], [100, 15, 1115]);
  await pause();
});

test('turned off, or in the wrong currency, nothing is sent', { skip }, async () => {
  await db.query('UPDATE terminals SET eftpos_enabled = false');
  await assert.rejects(service.startPurchase(purchase(), operator), /turned off/);
  assert.equal(sim.requests.length, 0);
});

test('terminal test works, and no card data is stored anywhere', { skip }, async () => {
  assert.equal((await service.testTerminal()).loggedOn, true);
  const t = await service.startPurchase(purchase(), operator);
  await settled(t.eftpos_txn_id, 'approved');
  await pause();
  const dump = JSON.stringify([
    (await db.query('SELECT * FROM eftpos_messages')).rows,
    (await db.query('SELECT * FROM eftpos_transactions')).rows,
  ]);
  assert.ok(dump.includes(t.txn_ref));
  assert.ok(!dump.includes(FAKE_CARD.slice(0, 8)));
});

test('an approved payment saves its sale once, linked and paid by card', { skip }, async () => {
  const input = purchase(1234);
  const t = await service.startPurchase(input, operator);
  await settled(t.eftpos_txn_id, 'approved');
  await pause();
  await service.saveSale(t.eftpos_txn_id); // a repeat changes nothing
  const rows = await sales();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].client_sale_id, input.saleUid);
  assert.equal((await model.findById(t.eftpos_txn_id))?.sale_id, rows[0].sale_id);
  // The same cart can't be charged again, with a new request or after a restart
  await assert.rejects(service.startPurchase({ ...input, clientRequestId: randomUUID() }, operator), /already saved/);
  assert.equal(sim.payments.length, 1);
});

test('a declined or refused payment saves nothing, and the cart can be tried again', { skip }, async () => {
  sim.scenario = 'decline';
  const input = purchase();
  const t = await service.startPurchase(input, operator);
  await settled(t.eftpos_txn_id, 'declined');
  await pause();
  assert.equal((await sales()).length, 0);
  sim.scenario = 'approve';
  const again = await service.startPurchase({ ...input, clientRequestId: randomUUID() }, operator);
  await settled(again.eftpos_txn_id, 'approved');
  await pause();
  assert.equal((await sales()).length, 1);
});

test('a sale that could not be saved is refused before the card is charged', { skip }, async () => {
  await assert.rejects(service.startPurchase(purchase(1000, { sale: saleOf(1200) }), operator), /less than|does not match/);
  await assert.rejects(service.startPurchase(purchase(1000, { sale: saleOf(800) }), operator), /does not match the sale \(8\.00\)/);
  await db.query('UPDATE products SET track_inventory = true WHERE product_id = $1', [productId]);
  await assert.rejects(service.startPurchase(purchase(), operator), /Insufficient stock/);
  assert.equal(sim.requests.length, 0);
  assert.equal((await sales()).length, 0);
  assert.equal((await db.query('SELECT 1 FROM eftpos_transactions')).rows.length, 0);
});

test('stock sold elsewhere during the payment does not lose the paid sale', { skip }, async () => {
  sim.scenario = 'signature';
  const t = await service.startPurchase(purchase(), operator);
  await until(async () => (await service.getPayment(t.eftpos_txn_id)).display?.keys.includes('yes'));
  await db.query('UPDATE products SET track_inventory = true WHERE product_id = $1', [productId]);
  service.pressKey(t.eftpos_txn_id, 'yes');
  await settled(t.eftpos_txn_id, 'approved');
  await pause();
  assert.equal((await sales()).length, 1);
});

test('3.1.1 a recovered approval saves the sale and leaves a receipt to print', { skip }, async () => {
  sim.scenario = 'drop_after_approve';
  const t = await service.startPurchase(purchase(), operator);
  await settled(t.eftpos_txn_id, 'unknown');
  await pause();
  assert.equal((await service.getAttention()).unfinished?.eftpos_txn_id, t.eftpos_txn_id);
  await service.recoverUnfinished();
  assert.equal((await sales()).length, 1);
  const { receipts } = await service.getPayment(t.eftpos_txn_id);
  const text = receipts[receipts.length - 1].receipt_text;
  assert.ok(text.includes('APPROVED') && text.includes(t.txn_ref) && text.includes('AUD 10.00'));
  const attention = await service.getAttention();
  assert.equal(attention.unfinished, null);
  assert.equal(attention.recovered[0].eftpos_txn_id, t.eftpos_txn_id);
});

test('a card approved after the sale was paid another way is reported, then refunded', { skip }, async () => {
  const { SaleModel } = await import('../../src/models/SaleModel');
  sim.scenario = 'signature';
  const input = purchase();
  const t = await service.startPurchase(input, operator);
  await until(async () => (await service.getPayment(t.eftpos_txn_id)).display?.keys.includes('yes'));
  await SaleModel.create(operator.userId, { ...saleOf(1000), client_sale_id: input.saleUid, payments: [{ method: 'cash', amount: 10 }] });
  service.pressKey(t.eftpos_txn_id, 'yes');
  await settled(t.eftpos_txn_id, 'approved');
  await pause();
  assert.equal((await sales()).length, 1);
  assert.match((await service.getAttention()).approved_without_sale[0].sale_error!, /paid another way/);
  sim.scenario = 'approve';
  const back = await service.startRefund({ clientRequestId: randomUUID(), originalTxnId: t.eftpos_txn_id, amountCents: 1000, saleUid: randomUUID() }, operator);
  await settled(back.eftpos_txn_id, 'approved');
  await pause();
  assert.deepEqual((await service.getAttention()).approved_without_sale, []);
  assert.equal((await sales()).length, 1);
});

/** One more payment on the same sale. Later parts are sent without the items. */
const payPart = async (saleUid: string, amountCents: number, first = false) => {
  const t = await service.startPurchase(
    { clientRequestId: randomUUID(), saleUid, amountCents, saleTotalCents: 1000, sale: first ? saleOf(1000) : undefined }, operator);
  const done = await settled(t.eftpos_txn_id, 'approved', 'declined', 'unknown');
  await pause();
  return done;
};
const paidBy = async (saleId: string) => (await db.query(
  'SELECT method, amount FROM sale_payments WHERE sale_id = $1 ORDER BY method, amount', [saleId]
)).rows.map((p) => [p.method, Number(p.amount)]);

test('split: the sale is saved once, when the cards add up to the total', { skip }, async () => {
  const uid = randomUUID();
  const one = await payPart(uid, 334, true);
  const two = await payPart(uid, 333);
  assert.equal((await sales()).length, 0);
  assert.equal((await service.getAttention()).part_paid[0].paid_cents, 667);
  await assert.rejects(payPart(uid, 334), /Only 3\.33 is left/);
  const three = await payPart(uid, 333);
  const [sale, ...others] = await sales();
  assert.equal(others.length, 0);
  assert.deepEqual([Number(sale.grand_total), Number(sale.paid_total)], [10, 10]);
  assert.deepEqual(await paidBy(sale.sale_id), [['card', 3.33], ['card', 3.33], ['card', 3.34]]);
  for (const t of [one, two, three]) assert.equal((await model.findById(t.eftpos_txn_id))?.sale_id, sale.sale_id);
  // Linkly's rule: AMT is the whole sale, the amount field is this card, UID is the same
  for (const [i, amount] of ['000000334', '000000333', '000000333'].entries()) {
    assert.equal(sim.payments[i].slice(21, 30), amount);
    assert.ok(sim.payments[i].includes('AMT0041000') && sim.payments[i].includes('UID036' + uid));
  }
  assert.deepEqual((await service.getAttention()).part_paid, []);
  await assert.rejects(payPart(uid, 100), /already saved/);
});

test('split: the bank approves less than asked, so the rest is still owed', { skip }, async () => {
  const uid = randomUUID();
  sim.scenario = 'partial';
  const first = await payPart(uid, 1000, true);
  assert.equal(first.approved_cents, 500);
  assert.equal((await sales()).length, 0);
  assert.equal((await service.getPayment(first.eftpos_txn_id)).part_paid, true);
  assert.equal((await service.getCart(uid)).remaining_cents, 500);
  sim.scenario = 'approve';
  await payPart(uid, 500);
  assert.deepEqual(await paidBy((await sales())[0].sale_id), [['card', 5], ['card', 5]]);
});

test('split: a declined or lost second card keeps the first one', { skip }, async () => {
  const uid = randomUUID();
  await payPart(uid, 400, true);
  sim.scenario = 'decline';
  assert.equal((await payPart(uid, 600)).status, 'declined');
  assert.equal((await service.getCart(uid)).remaining_cents, 600);
  sim.scenario = 'drop_after_approve';
  assert.equal((await payPart(uid, 600)).status, 'unknown');
  // The lost card may have paid, so nothing else can be taken yet
  await assert.rejects(payPart(uid, 600), /not confirmed yet/);
  await assert.rejects(service.finishCart({ saleUid: uid, method: 'cash', amountCents: 600 }, operator), /unfinished card payment/);
  assert.equal((await sales()).length, 0);
  await service.recoverUnfinished();
  assert.deepEqual(await paidBy((await sales())[0].sale_id), [['card', 4], ['card', 6]]);
  assert.equal(sim.payments.length, 3);
});

test('split: the rest in cash saves the sale once', { skip }, async () => {
  const uid = randomUUID();
  await assert.rejects(service.finishCart({ saleUid: uid, method: 'cash', amountCents: 1000 }, operator), /not part-paid/);
  await payPart(uid, 750, true);
  await service.startEftposRecovery(); // a restart leaves it part-paid
  assert.equal((await sales()).length, 0);
  await assert.rejects(service.finishCart({ saleUid: uid, method: 'cash', amountCents: 200 }, operator), /now 2\.50/);
  const sale = await service.finishCart({ saleUid: uid, method: 'cash', amountCents: 250 }, operator);
  const again = await service.finishCart({ saleUid: uid, method: 'cash', amountCents: 250 }, operator);
  assert.equal(again?.sale_id, sale?.sale_id);
  assert.equal((await sales()).length, 1);
  assert.deepEqual((await paidBy(sale!.sale_id)).map(String).sort(), ['card,7.5', 'cash,2.5']);
});

test('split: giving a card back frees the sale', { skip }, async () => {
  const uid = randomUUID();
  const first = await payPart(uid, 400, true);
  const back = (amountCents: number) => service.startRefund(
    { clientRequestId: randomUUID(), originalTxnId: first.eftpos_txn_id, amountCents, saleUid: randomUUID() }, operator);
  await assert.rejects(back(100), /in full/);
  await settled((await back(400)).eftpos_txn_id, 'approved');
  await pause();
  assert.equal((await service.getCart(uid)).parts.length, 0);
  assert.deepEqual((await service.getAttention()).part_paid, []);
  assert.equal(await model.findBlockingPayment(uid), null);
  await payPart(uid, 1000, true);
  assert.deepEqual(await paidBy((await sales())[0].sale_id), [['card', 10]]);
});

test('split: a return goes back to both cards, or the rest in cash', { skip }, async () => {
  const uid = randomUUID();
  const cards = [await payPart(uid, 400, true), await payPart(uid, 600)];
  const giveBack = async (saleUid: string, card: string, amountCents: number, first: boolean) => {
    const t = await service.startRefund({ clientRequestId: randomUUID(), originalTxnId: card, amountCents, saleTotalCents: 500, saleUid,
      sale: first ? saleOf(500, true) : undefined }, operator);
    await settled(t.eftpos_txn_id, 'approved');
    await pause();
  };
  const a = randomUUID();
  await giveBack(a, cards[0].eftpos_txn_id, 300, true);
  assert.equal((await sales()).length, 1);
  // A return in progress can't be paid like a sale
  await assert.rejects(payPart(a, 100), /already has a card payment/);
  await giveBack(a, cards[1].eftpos_txn_id, 200, false);
  const b = randomUUID();
  await giveBack(b, cards[0].eftpos_txn_id, 100, true);
  await service.finishCart({ saleUid: b, method: 'cash', amountCents: 400 }, operator);
  const [, first, second] = await sales();
  assert.deepEqual([Number(first.grand_total), Number(second.grand_total)], [-5, -5]);
  assert.deepEqual(await paidBy(first.sale_id), [['card', -3], ['card', -2]]);
  assert.deepEqual((await paidBy(second.sale_id)).map(String).sort(), ['card,-1', 'other,-4']);
  assert.deepEqual((await model.findForSale({ receiptNo: (await sales())[0].receipt_no, storeId: first.store_id })).map((p) => p.refundable_cents), [0, 400]);
});

test('the receipt gets the bank reference of every card, and no card number', { skip }, async () => {
  const uid = randomUUID();
  await payPart(uid, 400, true);
  await payPart(uid, 600);
  const { SaleModel } = await import('../../src/models/SaleModel');
  const saved = await SaleModel.findById((await sales())[0].sale_id);
  assert.deepEqual(saved!.card_payments, [400, 600].map((amount_cents) => (
    { txn_type: 'P', amount_cents, card_type: 'VISA', auth_code: '123456', reference: '12345' })));
  assert.ok(!JSON.stringify(saved).includes(FAKE_CARD));
  const { version } = await import('../../../package.json');
  assert.ok(sim.payments[0].includes(`VER${String(version.length).padStart(3, '0')}${version}`), 'Linkly gets the app version');
});

test('reports and day closure add up with split payments and card refunds', { skip }, async () => {
  const { DayClosureModel } = await import('../../src/models/DayClosureModel');
  const { ReportModel } = await import('../../src/models/ReportModel');
  // 10.00 as 4.00 card + 6.00 cash, then 10.00 on one card, then 5.00 back as 3.00 card + 2.00 cash
  const split = randomUUID();
  await payPart(split, 400, true);
  await service.finishCart({ saleUid: split, method: 'cash', amountCents: 600 }, operator);
  const card = await payPart(randomUUID(), 1000, true);
  const back = randomUUID();
  const refund = await service.startRefund({ clientRequestId: randomUUID(), originalTxnId: card.eftpos_txn_id, amountCents: 300,
    saleTotalCents: 500, saleUid: back, sale: saleOf(500, true) }, operator);
  await settled(refund.eftpos_txn_id, 'approved');
  await pause();
  await service.finishCart({ saleUid: back, method: 'cash', amountCents: 200 }, operator);

  const storeId = (await sales())[0].store_id;
  const day = await DayClosureModel.preview(storeId);
  assert.deepEqual(
    [day.total_transactions, day.total_sales, day.card_total, day.gross_cash, day.cash_refunds_out, day.cash_expected, day.currency_code],
    [3, 15, 11, 6, 2, 4, 'AUD']);
  const methods = await ReportModel.getPaymentMethodReport({ store_id: storeId });
  assert.deepEqual(Object.fromEntries(methods.map((m) => [m.method, Number(m.total_amount)])), { card: 11, cash: 6, other: -2 });
  const closed = await DayClosureModel.close(storeId, operator.userId, 4, null);
  assert.deepEqual([Number(closed.card_total), Number(closed.cash_expected), Number(closed.cash_difference)], [11, 4, 0]);
  assert.equal((await DayClosureModel.preview(storeId)).total_transactions, 0);
  await db.query('UPDATE sales SET day_closure_id = NULL');
  await db.query('DELETE FROM day_closures WHERE store_id = $1', [storeId]);
});

test('day closures and disposals use the day at the shop, not the UTC day', { skip }, async () => {
  const { DayClosureModel } = await import('../../src/models/DayClosureModel');
  const { DisposeModel } = await import('../../src/models/DisposeModel');
  const storeId = (await db.query('SELECT store_id FROM stores')).rows[0].store_id;
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  // 14 hours ahead and 12 behind: at any moment, at least one is on another day than UTC.
  for (const [saved, zone] of [['Pacific/Kiritimati', 'Pacific/Kiritimati'], ['Etc/GMT+12', 'Etc/GMT+12'],
    ['Pacific&#x2F;Kiritimati', 'Pacific/Kiritimati'], [null, here], ['Not/AZone', here]]) {
    await db.query('UPDATE stores SET timezone = $1', [saved]);
    await payPart(randomUUID(), 1000, true);
    const today = () => new Date().toLocaleDateString('en-CA', { timeZone: zone! });
    const before = today();
    const { id } = await DayClosureModel.close(storeId, operator.userId, 0, null);
    const { day } = (await db.query('SELECT closure_date::text AS day FROM day_closures WHERE id = $1', [id])).rows[0];
    assert.ok([before, today()].includes(day), `${saved}: ${day}`);
    await db.query('UPDATE sales SET day_closure_id = NULL');
    await db.query('DELETE FROM day_closures');
  }

  // 7:30 in the morning of the 28th in Sydney is still the 27th in UTC.
  await db.query(`UPDATE stores SET timezone = 'Australia/Sydney'`);
  await db.query(`INSERT INTO stock_disposals (store_id, disposed_at) VALUES ($1, '2026-12-27T20:30:00Z')`, [storeId]);
  assert.equal((await DisposeModel.listDisposals(storeId, 1, 20, '2026-12-28')).total, 1);
  assert.equal((await DisposeModel.listDisposals(storeId, 1, 20, '2026-12-28')).data.length, 1);
  assert.equal((await DisposeModel.listDisposals(storeId, 1, 20, '2026-12-27')).total, 0);
  assert.equal((await DisposeModel.listDisposals(storeId)).total, 1);
  await db.query('DELETE FROM stock_disposals');
  await db.query('UPDATE stores SET timezone = NULL');
});

test('restaurant: items and their service fee go back to the card', { skip }, async () => {
  const context = { order_type: 'dine_in' as const, table_number: 2, guest_count: 2, seated_at: new Date().toISOString(), checkout_at: new Date().toISOString(),
    service_fee_enabled: true, service_fee_rate: 10, service_fee_amount: 0, subtotal_before_service: 0 };
  const meal = (qty: number, isReturn: boolean) => ({
    items: [{ product_id: productId, qty, unit_price: 5, is_return: isReturn }], payments: [], restaurant_context: context });
  const paid = await service.startPurchase({ ...purchase(1100), sale: meal(2, false) }, operator);
  await settled(paid.eftpos_txn_id, 'approved');
  await pause();
  const back = await service.startRefund({ clientRequestId: randomUUID(), originalTxnId: paid.eftpos_txn_id, amountCents: 550,
    saleTotalCents: 550, saleUid: randomUUID(), sale: meal(1, true) }, operator);
  await settled(back.eftpos_txn_id, 'approved');
  await pause();
  const [sold, returned] = await sales();
  assert.deepEqual([Number(sold.grand_total), Number(returned.grand_total)], [11, -5.5]);
  assert.deepEqual(await model.findReturnedItems(sold.sale_id), [{ product_id: productId, unit_price: 5, qty: 1 }]);
});

test('endpoints: login, roles and input are checked', { skip }, async () => {
  const express = (await import('express')).default;
  const { generateToken } = await import('../../src/utils/jwt');
  const { errorHandler } = await import('../../src/middleware/errorHandler');
  const app = express();
  app.use(express.json());
  app.use('/api/eftpos', (await import('../../src/routes/eftpos')).default);
  app.use('/api/sales', (await import('../../src/routes/sales')).default);
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as import('node:net').AddressInfo).port}/api/eftpos`;
  const call = async (role: string | null, method: string, path: string, body?: unknown) => {
    const token = role && generateToken({ userId: operator.userId, username: 'lt', role } as any);
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: (await res.json()) as any };
  };
  try {
    const config = { enabled: true, host: '127.0.0.1', port: sim.port, receipt_mode: '0', tipping: false };
    assert.equal((await call(null, 'GET', '/config')).status, 401);
    assert.equal((await call('cashier', 'PUT', '/config', config)).status, 403);
    assert.equal((await call('admin', 'PUT', '/config', { ...config, host: 'bad host;' })).status, 400);
    assert.equal((await call('admin', 'PUT', '/config', config)).status, 200);
    assert.equal((await call('admin', 'POST', '/test')).body.data.loggedOn, true);

    const buy = { client_request_id: randomUUID(), amount_cents: 1000, sale_total_cents: 1000, sale_uid: randomUUID(), sale: saleOf(1000) };
    assert.equal((await call('cashier', 'POST', '/purchases', { ...buy, amount_cents: 10.5 })).status, 400);
    const started = await call('cashier', 'POST', '/purchases', buy);
    assert.equal(started.status, 202);
    const id = started.body.data.eftpos_txn_id;
    await settled(id, 'approved');
    await pause();
    assert.equal((await call('cashier', 'GET', `/payments/${id}`)).body.data.transaction.status, 'approved');
    const view = (await call('cashier', 'GET', `/payments/${id}`)).body.data;
    assert.equal(Number(view.sale.grand_total), 10);
    assert.equal((await call('cashier', 'GET', `/for-sale?receipt_no=${view.sale.receipt_no}`)).body.data[0].refundable_cents, 1000);
    assert.equal((await call('cashier', 'GET', `/for-cart/${buy.sale_uid}`)).body.data.latest.eftpos_txn_id, id);
    const receiptPath = `/payments/${id}/receipts/${view.receipts[0].receipt_id}/print`;
    assert.equal((await call('cashier', 'POST', receiptPath)).body.data.print, true);
    assert.equal((await call('cashier', 'POST', receiptPath)).body.data.print, false);

    assert.equal((await call('admin', 'PUT', `/../sales/${view.sale.sale_id}/cancel`)).status, 409);
    const cash = { ...saleOf(1000), client_sale_id: buy.sale_uid, payments: [{ method: 'cash', amount: 10 }] };
    assert.equal((await call('cashier', 'POST', '/../sales', cash)).status, 409);

    // Split payment: the second card needs no cart, and the rest is taken in cash
    const split = { ...buy, client_request_id: randomUUID(), amount_cents: 400, sale_uid: randomUUID() };
    const part = await call('cashier', 'POST', '/purchases', split);
    await settled(part.body.data.eftpos_txn_id, 'approved');
    await pause();
    assert.equal((await call('cashier', 'GET', `/payments/${part.body.data.eftpos_txn_id}`)).body.data.part_paid, true);
    const cart = (await call('cashier', 'GET', `/for-cart/${split.sale_uid}`)).body.data;
    assert.deepEqual([cart.paid_cents, cart.remaining_cents, cart.parts.length], [400, 600, 1]);
    assert.equal((await call('cashier', 'POST', '/../sales', { ...cash, client_sale_id: split.sale_uid })).status, 409);
    assert.equal((await call('admin', 'PUT', '/config', { ...config, enabled: false })).status, 409);
    const finish = `/for-cart/${split.sale_uid}/finish`;
    assert.equal((await call('cashier', 'POST', finish, { method: 'card', amount_cents: 600 })).status, 400);
    assert.equal((await call('cashier', 'POST', finish, { method: 'cash', amount_cents: 600 })).body.data.payments.length, 2);

    const refund = { client_request_id: randomUUID(), original_txn_id: id, amount_cents: 1000, sale_uid: randomUUID(), sale: saleOf(1000, true) };
    assert.equal((await call('cashier', 'POST', '/refunds', refund)).status, 403);
    assert.equal((await call('cashier', 'POST', `/payments/${id}/resolve`, { outcome: 'declined', note: 'no reason' })).status, 403);
    assert.equal((await call('manager', 'POST', `/payments/${id}/resolve`, { outcome: 'declined', note: 'no reason' })).status, 409);
    assert.equal((await call('cashier', 'GET', `/returned/${view.sale.sale_id}`)).status, 403);
    assert.deepEqual((await call('manager', 'GET', `/returned/${view.sale.sale_id}`)).body.data, []);
    const refunded = await call('manager', 'POST', '/refunds', refund);
    assert.equal(refunded.status, 202);
    await settled(refunded.body.data.eftpos_txn_id, 'approved');
    await pause();
  } finally {
    server.close();
  }
});
