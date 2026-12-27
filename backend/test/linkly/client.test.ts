import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { LinklyExchange, LinklyNotSentError, LinklyOutcomeUnknownError } from '../../src/services/linkly/client';
import { buildTransactionRequest, parseTransactionResponse } from '../../src/services/linkly/protocol';
import { LinklySimulator } from './simulator';

let sim: LinklySimulator;
beforeEach(async () => { sim = new LinklySimulator(); await sim.start(); });
afterEach(() => sim.stop());

const request = buildTransactionRequest({
  txnType: 'P', amountCents: 1000, txnRef: 'T1', receiptMode: '0', currencyCode: 'AUD', pad: { AMT: '1000' },
});
const options = () => ({ host: '127.0.0.1', port: sim.port, connectTimeoutMs: 500, idleTimeoutMs: 300 });

test('receipts are stored and acknowledged before the result', async () => {
  const seen: string[] = [];
  const reply = await new LinklyExchange(options(), {
    onReceipt: async (type, text) => { await new Promise((r) => setTimeout(r, 20)); seen.push(type + text.split('\r')[0]); },
  }).run(request);
  assert.equal(parseTransactionResponse(reply).success, true);
  assert.deepEqual(seen, ['C', 'RCUSTOMER RECEIPT']);
  assert.equal(sim.requests.filter((m) => m[5] === '3').length, 2);
});

test('a receipt that cannot be stored does not stop the payment', async () => {
  const reply = await new LinklyExchange(options(), { onReceipt: async () => { throw new Error('disk full'); } }).run(request);
  assert.equal(parseTransactionResponse(reply).success, true);
});

test('no EFT-Client means "not sent"', async () => {
  const port = sim.port;
  await sim.stop();
  await assert.rejects(new LinklyExchange({ ...options(), port }).run(request), LinklyNotSentError);
  sim = new LinklySimulator();
  await sim.start();
});

test('nothing is sent if the payment could not be saved first', async () => {
  const exchange = new LinklyExchange(options(), { beforeSend: async () => { throw new Error('db down'); } });
  await assert.rejects(exchange.run(request), LinklyNotSentError);
  assert.equal(sim.requests.length, 0);
});

for (const scenario of ['silent', 'drop_after_approve', 'garbage'] as const) {
  test(`"${scenario}" after sending means "unknown"`, async () => {
    sim.scenario = scenario;
    await assert.rejects(new LinklyExchange(options()).run(request), LinklyOutcomeUnknownError);
    assert.equal(sim.payments.length, 1);
  });
}
