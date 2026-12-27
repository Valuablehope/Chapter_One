import { CustomError } from '../../middleware/errorHandler';
import { EftposConfig, EftposModel, EftposTransaction, OPEN_STATUSES } from '../../models/EftposModel';
import { CreateSaleData, SaleModel, SaleWithDetails } from '../../models/SaleModel';
import { StoreSettingsModel } from '../../models/StoreSettingsModel';
import { logger } from '../../utils/logger';
import { scheduleSnapshotPush } from '../dashboardSnapshotService';
import { LinklyClientOptions, LinklyExchange, LinklyHandlers, LinklyNotSentError } from './client';
import {
  buildGetLastRequest,
  buildStatusRequest,
  buildTransactionRequest,
  LastTransactionResult,
  maskForLog,
  PadTags,
  parseGetLastResponse,
  parseStatusResponse,
  parseTransactionResponse,
  PosKey,
  StatusResult,
  TerminalDisplay,
} from './protocol';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { version: POS_VERSION } = require('../../../package.json');

// Name and version must match the ones given to Linkly for accreditation.
const POS_NAME = 'Chapter One POS';
// Identifies this POS product, the same for every shop. Confirm with Linkly before release.
const POS_VENDOR_ID = '8d254a9a-d81e-4cb6-8efa-23aef9026b42';
// First character: the POS can scan a customer's barcode for the terminal. Not supported.
const POS_CAPABILITIES = '0000';

const SUPPORTED_CURRENCIES = ['AUD', 'NZD'];

const RECOVERY_INTERVAL_MS = 15_000;
// A payment can stay active on the PIN pad while the POS restarts, for up to 180 seconds
const RECOVERY_ATTEMPTS = 13;

export interface Operator {
  userId: string;
  username: string;
}

interface ActivePayment {
  id: string;
  exchange: LinklyExchange;
  display: TerminalDisplay | null;
}

/** The backend runs on the till itself, so there is one PIN pad per process. */
let active: ActivePayment | null = null;
let busy = false;

/** Shorter timeouts for automated tests only. */
let timeouts: Pick<LinklyClientOptions, 'connectTimeoutMs' | 'idleTimeoutMs'> = {};
export function setTimeoutsForTests(value: typeof timeouts): void {
  timeouts = value;
}

/** Writes the masked log in order, without holding up the payment. */
function createMessageLog(id: string | null): NonNullable<LinklyHandlers['onMessage']> {
  let queue: Promise<void> = Promise.resolve();
  return (direction, message) => {
    const masked = maskForLog(message, direction);
    queue = queue
      .then(() => EftposModel.addMessage(id, direction, masked))
      .catch((error) => logger.error('Could not save a Linkly log entry', { error: error.message }));
  };
}

function connectionOf(config: EftposConfig): LinklyClientOptions {
  return { host: config.eftpos_host, port: config.eftpos_port, ...timeouts };
}

export async function getTillConfig(): Promise<EftposConfig> {
  const store = await SaleModel.getDefaultStore();
  const terminal = store && (await SaleModel.getDefaultTerminal(store.store_id));
  const config = terminal && (await EftposModel.getConfig(terminal.terminal_id));
  if (!config) throw new CustomError('No active terminal is set up for this till', 409);
  return config;
}

async function requireEnabled(): Promise<EftposConfig> {
  const config = await getTillConfig();
  if (!config.eftpos_enabled) throw new CustomError('Card payments through Linkly are turned off on this till', 409);
  return config;
}

function claim(): void {
  if (busy) throw new CustomError('The card terminal is already in use', 409, { code: 'EFTPOS_BUSY' });
  busy = true;
}

function padFor(txn: EftposTransaction, operator: Operator): PadTags {
  const name = operator.username.replace(/\|/g, ' ').slice(0, 60);
  const tags: PadTags = {
    OPR: `${operator.userId}|${name}`,
    AMT: String(txn.sale_total_cents),
    UID: txn.sale_uid,
    NME: POS_NAME,
    VER: POS_VERSION,
    VND: POS_VENDOR_ID,
    PCM: POS_CAPABILITIES,
  };
  if (txn.txn_type === 'R' && txn.rfn) tags.RFN = txn.rfn;
  return tags;
}

type SalePart = CreateSaleData['payments'][number];

const money = (cents: number) => (cents / 100).toFixed(2);

/**
 * How far a sale is paid. One sale can take several card payments: a split
 * bill, or a bank that approved less than was asked.
 */
export async function getCart(saleUid: string) {
  const parts = await EftposModel.findParts(saleUid);
  const total = parts[0]?.sale_total_cents ?? 0;
  const paid = parts.reduce((sum, p) => sum + p.part_cents, 0);
  return { parts, total_cents: total, paid_cents: paid, remaining_cents: Math.max(0, total - paid) };
}

/**
 * Everything that could stop the sale from being saved is checked before the
 * first card is charged: products, stock, limits and the exact total.
 */
async function checkSale(sale: CreateSaleData, saleUid: string, signedCents: number, operator: Operator): Promise<void> {
  let total: number;
  try {
    const record = { ...sale, client_sale_id: saleUid, payments: [{ method: 'card', amount: signedCents / 100 }] as SalePart[] };
    const checked = await SaleModel.create(operator.userId, record, { dryRun: true });
    total = Math.round(Number(checked.grand_total) * 100);
  } catch (error) {
    // Nothing has been charged, so staff can fix the cart and try again
    if (error instanceof CustomError || (error as { code?: string }).code) throw error;
    throw new CustomError((error as Error).message, 409);
  }
  if (total !== signedCents) {
    throw new CustomError(
      `The total on screen (${money(signedCents)}) does not match the sale (${money(total)}). Nothing was charged.`,
      409
    );
  }
}

/**
 * Checks that this card payment (or refund) may be added to the sale. The
 * first one fixes what is being sold; later ones only pay the rest of it.
 */
async function nextPart(
  type: 'P' | 'R',
  input: { saleUid: string; amountCents: number; saleTotalCents: number; sale?: CreateSaleData },
  operator: Operator
): Promise<{ sale: CreateSaleData; saleTotalCents: number }> {
  if (await EftposModel.findSaleId(input.saleUid)) {
    throw new CustomError('This sale is already saved', 409, { code: 'EFTPOS_ALREADY_PAID' });
  }
  const blocking = await EftposModel.findBlockingPayment(input.saleUid);
  if (blocking && OPEN_STATUSES.includes(blocking.status)) {
    throw new CustomError('This sale has a card payment that is not confirmed yet', 409, { code: 'EFTPOS_ALREADY_PAID' });
  }
  const cart = await getCart(input.saleUid);
  if (!cart.parts.length) {
    if (!input.sale) throw new CustomError('The sale has no items', 400);
    if (input.amountCents > input.saleTotalCents) throw new CustomError('The payment is more than the sale total', 400);
    await checkSale(input.sale, input.saleUid, type === 'R' ? -input.saleTotalCents : input.saleTotalCents, operator);
    return { sale: input.sale, saleTotalCents: input.saleTotalCents };
  }
  if (cart.parts[0].txn_type !== type || cart.remaining_cents === 0) {
    throw new CustomError('This sale already has a card payment. Finish or refund that one first.', 409, { code: 'EFTPOS_ALREADY_PAID' });
  }
  if (input.amountCents > cart.remaining_cents) {
    throw new CustomError(`Only ${money(cart.remaining_cents)} is left on this sale`, 409);
  }
  const sale = (await EftposModel.getSaleSnapshot(cart.parts[0].eftpos_txn_id)) as CreateSaleData;
  return { sale, saleTotalCents: cart.total_cents };
}

/**
 * Saves the sale once its payments add up to the total. `rest` is the part not
 * paid by card. Returns false while there is still something to pay.
 */
async function saveCart(saleUid: string, cashierId: string, rest?: { method: SalePart['method']; cents: number }): Promise<boolean> {
  const { parts, paid_cents, total_cents } = await getCart(saleUid);
  const paid = paid_cents + (rest?.cents ?? 0);
  if (!parts.length || paid < total_cents) return false;
  if (paid > total_cents) {
    throw new Error(`The cards were charged ${money(paid)}, which is more than the sale total of ${money(total_cents)}`);
  }
  const sign = parts[0].txn_type === 'R' ? -1 : 1;
  const payments: SalePart[] = parts.map((p) => ({ method: 'card', amount: (sign * p.part_cents) / 100 }));
  if (rest) payments.push({ method: rest.method, amount: (sign * rest.cents) / 100 });

  const sale = (await EftposModel.getSaleSnapshot(parts[0].eftpos_txn_id)) as CreateSaleData;
  await SaleModel.create(cashierId, { ...sale, client_sale_id: saleUid, payments }, { eftposTxnIds: parts.map((p) => p.eftpos_txn_id) });
  if (!(await EftposModel.findById(parts[0].eftpos_txn_id))?.sale_id) {
    throw new Error('This sale was already paid another way. Refund the card.');
  }
  if (process.env.NODE_ENV !== 'test') scheduleSnapshotPush();
  return true;
}

/** Follows up an approved payment. Safe to repeat. Never throws: the reason is stored for staff. */
export async function saveSale(id: string): Promise<void> {
  try {
    const txn = await EftposModel.findById(id);
    if (!txn || txn.status !== 'approved' || txn.sale_id) return;
    if (!(await EftposModel.getSaleSnapshot(id))) {
      // A refund of a payment that never became a sale
      if (txn.original_txn_id) await EftposModel.clearSaleErrors(txn.original_txn_id);
      return;
    }
    await saveCart(txn.sale_uid, txn.cashier_id);
  } catch (error) {
    const message = (error as Error).message;
    logger.error('Approved card payment could not be saved as a sale', { id, error: message });
    await EftposModel.setSaleError(id, message).catch((dbError) =>
      logger.error('Could not store the reason', { id, error: dbError.message }));
  }
}

/** The same, asked for by staff. Holds the till, so a refund can't start halfway. */
export async function retrySale(id: string): Promise<void> {
  claim();
  try {
    await saveSale(id);
  } finally {
    busy = false;
  }
}

/** Takes the rest of a part-paid sale in cash or by voucher, and saves the sale. */
export async function finishCart(
  input: { saleUid: string; method: 'cash' | 'voucher'; amountCents: number },
  operator: Operator
): Promise<SaleWithDetails | null> {
  claim();
  try {
    // A repeated click, or an answer that got lost: the sale is already there
    let saleId = await EftposModel.findSaleId(input.saleUid);
    if (!saleId) {
      const till = await getTillConfig();
      if (await EftposModel.findOpen(till.terminal_id)) {
        throw new CustomError('This till has an unfinished card payment. Check its result first.', 409, { code: 'EFTPOS_UNFINISHED' });
      }
      const cart = await getCart(input.saleUid);
      if (!cart.parts.length || !cart.remaining_cents) throw new CustomError('This sale is not part-paid by card', 409);
      if (input.amountCents !== cart.remaining_cents) {
        throw new CustomError(`The amount left is now ${money(cart.remaining_cents)}`, 409);
      }
      // Money handed back in cash is recorded as 'other', like every cash refund in the POS
      const method = cart.parts[0].txn_type === 'R' ? 'other' : input.method;
      try {
        await saveCart(input.saleUid, operator.userId, { method, cents: cart.remaining_cents });
      } catch (error) {
        throw error instanceof CustomError ? error : new CustomError((error as Error).message, 409);
      }
      saleId = await EftposModel.findSaleId(input.saleUid);
    }
    return saleId ? await SaleModel.findById(saleId) : null;
  } finally {
    busy = false;
  }
}

/** The terminal prints nothing for a payment settled by a lookup, so the POS writes the receipt. */
function recoveredReceipt(txn: EftposTransaction): string {
  const line = (label: string, value: string) => `${label.padEnd(10)}${value}`;
  return [
    'CARD PAYMENT CHECKED',
    'AFTER AN INTERRUPTION',
    '',
    line('TYPE', txn.txn_type === 'R' ? 'REFUND' : 'PURCHASE'),
    line('AMOUNT', `${txn.currency_code} ${(txn.amount_cents / 100).toFixed(2)}`),
    line('RESULT', txn.status === 'approved' ? 'APPROVED' : 'NOT APPROVED'),
    ...(txn.response_text ? [`${txn.response_code ?? ''} ${txn.response_text}`.trim()] : []),
    line('TXN REF', txn.txn_ref),
    ...(txn.host_ref ? [line('REF', txn.host_ref)] : []),
    line('DATE', new Date(txn.created_at).toLocaleString('en-AU', { hour12: false })),
  ].join('\r\n');
}

/** Runs one payment to its end. Every path leaves a truthful status in the database. */
async function runPayment(txn: EftposTransaction, config: EftposConfig, operator: Operator): Promise<void> {
  let receiptType = 'R';
  try {
    const request = buildTransactionRequest({
      txnType: txn.txn_type,
      amountCents: txn.amount_cents,
      txnRef: txn.txn_ref,
      receiptMode: config.eftpos_receipt_mode,
      enableTip: config.eftpos_tipping && txn.txn_type === 'P',
      currencyCode: txn.currency_code,
      pad: padFor(txn, operator),
    });
    const exchange = new LinklyExchange(connectionOf(config), {
      beforeSend: () => EftposModel.markSent(txn.eftpos_txn_id),
      onMessage: createMessageLog(txn.eftpos_txn_id),
      onDisplay: (display) => { if (active) active.display = display; },
      onReceipt: async (subCode, text) => {
        // Linkly first announces the type (C, M, ...), then sends the text as type R
        if (subCode !== 'R') { receiptType = subCode; return; }
        await EftposModel.addReceipt(txn.eftpos_txn_id, receiptType, text);
        receiptType = 'R';
      },
    });
    active = { id: txn.eftpos_txn_id, exchange, display: null };

    const result = parseTransactionResponse(await exchange.run(request));
    if (result.txnRef !== txn.txn_ref || result.txnType !== txn.txn_type) {
      throw new Error('Linkly answered for a different transaction');
    }
    await EftposModel.saveResult(txn.eftpos_txn_id, result, false);
    await saveSale(txn.eftpos_txn_id);
  } catch (error) {
    const message = (error as Error).message;
    logger.error('Card payment did not complete normally', { txnRef: txn.txn_ref, error: message });
    await settleAfterError(txn.eftpos_txn_id, error as Error);
  } finally {
    active = null;
    busy = false;
  }
}

async function settleAfterError(id: string, error: Error): Promise<void> {
  try {
    // 'created' means the request was never written, whatever went wrong
    const current = await EftposModel.findById(id);
    const neverSent = error instanceof LinklyNotSentError || current?.status === 'created';
    await EftposModel.markUnfinished(id, neverSent ? 'not_sent' : 'unknown', error.message);
    if (!neverSent) scheduleRecovery();
  } catch (dbError) {
    // The row stays 'created' or 'sent', which still blocks the till and is recovered later
    logger.error('Could not update a card payment', { id, error: (dbError as Error).message });
    scheduleRecovery();
  }
}

/** Returns the payment for a repeated request, so a double click can't charge twice. */
async function findRepeat(clientRequestId: string, same: (t: EftposTransaction) => boolean) {
  const existing = await EftposModel.findByClientRequestId(clientRequestId);
  if (existing && !same(existing)) throw new CustomError('This request ID was used for a different payment', 409);
  return existing;
}

export async function startPurchase(input: {
  clientRequestId: string;
  amountCents: number;
  saleTotalCents: number;
  saleUid: string;
  /** Needed for the first payment of a sale only */
  sale?: CreateSaleData;
}, operator: Operator): Promise<EftposTransaction> {
  const repeat = await findRepeat(input.clientRequestId, (t) =>
    t.txn_type === 'P' && t.amount_cents === input.amountCents && t.sale_uid === input.saleUid);
  if (repeat) return repeat;

  const config = await requireEnabled();
  const settings = await StoreSettingsModel.findByStoreId(config.store_id);
  const currencyCode = settings?.currency_code || 'AUD';
  if (!SUPPORTED_CURRENCIES.includes(currencyCode)) {
    throw new CustomError(`Linkly payments need the store currency to be AUD or NZD, not ${currencyCode}`, 409);
  }
  claim();
  let txn: EftposTransaction;
  try {
    const part = await nextPart('P', input, operator);
    txn = await EftposModel.createPurchase({
      ...input, ...part, config, cashierId: operator.userId, currencyCode,
    });
  } catch (error) {
    busy = false;
    throw error;
  }
  void runPayment(txn, config, operator);
  return txn;
}

export async function startRefund(input: {
  clientRequestId: string;
  originalTxnId: string;
  amountCents: number;
  /** Total of the return, when it goes back to more than one card */
  saleTotalCents?: number;
  saleUid: string;
  /** The returned items. Left out for the next card of a return, or to give back a payment that never became a sale. */
  sale?: CreateSaleData;
}, operator: Operator): Promise<EftposTransaction> {
  const repeat = await findRepeat(input.clientRequestId, (t) =>
    t.txn_type === 'R' && t.amount_cents === input.amountCents && t.original_txn_id === input.originalTxnId);
  if (repeat) return repeat;

  const config = await requireEnabled();
  claim();
  let txn: EftposTransaction;
  try {
    const saleTotalCents = input.saleTotalCents ?? input.amountCents;
    const isReturn = input.sale || (await getCart(input.saleUid)).parts.length > 0;
    const part = isReturn ? await nextPart('R', { ...input, saleTotalCents }, operator) : { sale: null, saleTotalCents };
    txn = await EftposModel.createRefund({ ...input, ...part, config, cashierId: operator.userId });
  } catch (error) {
    busy = false;
    throw error;
  }
  void runPayment(txn, config, operator);
  return txn;
}

export async function getPayment(id: string) {
  const transaction = await EftposModel.findById(id);
  if (!transaction) throw new CustomError('Card payment not found', 404);
  const receipts = await EftposModel.getReceipts(id);
  const sale = transaction.sale_id ? await SaleModel.findById(transaction.sale_id) : null;
  const running = active?.id === id;
  // Set when this payment covered only a part and more has to be paid
  const cart = transaction.status === 'approved' && !sale ? await getCart(transaction.sale_uid) : null;
  return { transaction, receipts, sale, part_paid: !!cart && cart.remaining_cents > 0, running, display: running ? active!.display : null };
}

/** What staff need to deal with on this till. */
export async function getAttention() {
  const till = await getTillConfig();
  const [open, unsaved, recovered, partPaid] = await Promise.all([
    EftposModel.findOpen(till.terminal_id),
    EftposModel.findApprovedWithoutSale(till.terminal_id),
    EftposModel.findRecoveredUnprinted(till.terminal_id),
    EftposModel.findPartPaid(till.terminal_id),
  ]);
  return {
    unfinished: open && active?.id !== open.eftpos_txn_id ? open : null,
    // Without an error the sale is being saved right now
    approved_without_sale: unsaved.filter((t) => t.sale_error),
    recovered,
    part_paid: partPaid,
  };
}

export function pressKey(id: string, key: PosKey, data?: string): void {
  if (active?.id !== id) throw new CustomError('This payment is no longer active on the terminal', 409);
  if (!active.display?.keys.includes(key)) throw new CustomError('That button is not available right now', 409);
  if (!active.exchange.sendKey(key, data)) throw new CustomError('The terminal is not ready', 409);
}

export async function testTerminal(): Promise<StatusResult> {
  const config = await getTillConfig();
  claim();
  try {
    const exchange = new LinklyExchange(
      { ...connectionOf(config), idleTimeoutMs: timeouts.idleTimeoutMs ?? 30_000 },
      { onMessage: createMessageLog(null) }
    );
    return parseStatusResponse(await exchange.run(buildStatusRequest()));
  } catch (error) {
    throw new CustomError((error as Error).message, 503);
  } finally {
    busy = false;
  }
}

// --- Recovery ---------------------------------------------------------------

/**
 * Looks up this till's unfinished payment. Returns it with its new status, or
 * null when there is nothing to recover. It never sends a payment.
 */
export async function recoverUnfinished(): Promise<EftposTransaction | null> {
  const config = await getTillConfig();
  const txn = await EftposModel.findOpen(config.terminal_id);
  if (!txn) return null;
  if (active?.id === txn.eftpos_txn_id) return txn; // still running normally

  claim();
  try {
    if (txn.status === 'created') {
      // markSent() is saved before anything is written, so this never left the POS
      await EftposModel.markUnfinished(txn.eftpos_txn_id, 'not_sent', 'The POS stopped before the payment was sent');
      return await EftposModel.findById(txn.eftpos_txn_id);
    }

    const lookUp = async (ref?: string): Promise<LastTransactionResult> => {
      const exchange = new LinklyExchange(connectionOf(config), { onMessage: createMessageLog(txn.eftpos_txn_id) });
      return parseGetLastResponse(await exchange.run(buildGetLastRequest(ref)));
    };
    const matches = (r: LastTransactionResult) =>
      r.callSucceeded && r.txnRef === txn.txn_ref && r.txnType === txn.txn_type;

    let result = await lookUp();
    // Something else may have used the PIN pad since; newer EFT-Clients can search by reference
    if (!matches(result)) result = await lookUp(txn.txn_ref);

    if (matches(result)) {
      await EftposModel.saveResult(txn.eftpos_txn_id, result, true);
      const settled = await EftposModel.findById(txn.eftpos_txn_id);
      if (settled) await EftposModel.addReceipt(settled.eftpos_txn_id, 'R', recoveredReceipt(settled));
      await saveSale(txn.eftpos_txn_id);
    } else {
      await EftposModel.markUnfinished(txn.eftpos_txn_id, 'unknown', 'Linkly has no matching transaction yet');
    }
  } catch (error) {
    logger.warn('Card payment recovery failed', { txnRef: txn.txn_ref, error: (error as Error).message });
    await EftposModel.markUnfinished(txn.eftpos_txn_id, 'unknown', (error as Error).message);
  } finally {
    busy = false;
  }
  return EftposModel.findById(txn.eftpos_txn_id);
}

let recoveryTimer: NodeJS.Timeout | null = null;

function scheduleRecovery(attemptsLeft = RECOVERY_ATTEMPTS, delayMs = RECOVERY_INTERVAL_MS): void {
  // The newest request wins: it has the full number of attempts for the latest payment
  if (recoveryTimer) clearTimeout(recoveryTimer);
  recoveryTimer = setTimeout(async () => {
    recoveryTimer = null;
    let unresolved = true;
    try {
      const txn = await recoverUnfinished();
      unresolved = !!txn && OPEN_STATUSES.includes(txn.status);
    } catch (error) {
      logger.warn('Card payment recovery will retry', { error: (error as Error).message });
    }
    if (unresolved && attemptsLeft > 1 && !recoveryTimer) scheduleRecovery(attemptsLeft - 1);
  }, delayMs);
  recoveryTimer.unref();
}

/** Called at startup: settles a payment that was running when the POS stopped. */
export async function startEftposRecovery(): Promise<void> {
  try {
    const config = await getTillConfig();
    // Approved just before the POS stopped, so the sale was never saved
    for (const txn of await EftposModel.findApprovedWithoutSale(config.terminal_id)) {
      await saveSale(txn.eftpos_txn_id);
    }
    if (await EftposModel.findOpen(config.terminal_id)) {
      logger.warn('Unfinished card payment found at startup, checking its result with Linkly');
      scheduleRecovery(RECOVERY_ATTEMPTS, 0);
    }
  } catch (error) {
    logger.warn('Could not check for unfinished card payments', { error: (error as Error).message });
  }
}
