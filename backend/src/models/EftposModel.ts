import { randomBytes } from 'crypto';
import { pool } from '../config/database';
import { CustomError } from '../middleware/errorHandler';
import { ReceiptMode, TransactionResult } from '../services/linkly/protocol';
import { BaseModel } from './BaseModel';

export type EftposStatus =
  | 'created'    // saved, not sent yet
  | 'sent'       // sent to Linkly, waiting for the result
  | 'approved'
  | 'declined'
  | 'timed_out'  // Linkly reported an operator timeout: not paid
  | 'not_sent'   // never reached Linkly: not paid
  | 'unknown';   // may have been paid, must be looked up

export const OPEN_STATUSES: EftposStatus[] = ['created', 'sent', 'unknown'];

export interface EftposConfig {
  terminal_id: string;
  store_id: string;
  eftpos_enabled: boolean;
  eftpos_host: string;
  eftpos_port: number;
  eftpos_receipt_mode: ReceiptMode;
  eftpos_tipping: boolean;
}

export interface EftposTransaction {
  eftpos_txn_id: string;
  client_request_id: string;
  store_id: string;
  terminal_id: string;
  cashier_id: string;
  txn_ref: string;
  txn_type: 'P' | 'R';
  status: EftposStatus;
  amount_cents: number;
  sale_total_cents: number;
  currency_code: string;
  approved_cents: number | null;
  tip_cents: number | null;
  surcharge_cents: number | null;
  final_total_cents: number | null;
  sale_uid: string;
  sale_id: string | null;
  sale_error: string | null;
  original_txn_id: string | null;
  response_code: string | null;
  response_text: string | null;
  rfn: string | null;
  host_ref: string | null;
  recovered: boolean;
  created_at: string;
  sent_at: string | null;
  completed_at: string | null;
}

/** One approved card payment of a sale that is not saved yet. */
export interface EftposPart extends EftposTransaction {
  /** What it adds to the sale: approved, less anything given back */
  part_cents: number;
}

export interface PartPaidSale {
  sale_uid: string;
  txn_type: 'P' | 'R';
  currency_code: string;
  total_cents: number;
  paid_cents: number;
}

export interface EftposReceipt {
  receipt_id: string;
  receipt_type: string;
  receipt_text: string;
  created_at: string;
  printed_at: string | null;
}

export interface NewPurchase {
  clientRequestId: string;
  config: EftposConfig;
  cashierId: string;
  amountCents: number;
  saleTotalCents: number;
  saleUid: string;
  currencyCode: string;
  /** The sale to save once the card is approved */
  sale: unknown;
}

export interface NewRefund {
  clientRequestId: string;
  config: EftposConfig;
  cashierId: string;
  originalTxnId: string;
  amountCents: number;
  saleTotalCents: number;
  saleUid: string;
  /** The return to save; null when the payment never became a sale */
  sale: unknown | null;
}

const COLUMNS = `
  eftpos_txn_id, client_request_id, store_id, terminal_id, cashier_id, txn_ref, txn_type, status,
  amount_cents, sale_total_cents, currency_code, approved_cents, tip_cents, surcharge_cents,
  final_total_cents, sale_uid, sale_id, sale_error, original_txn_id, response_code, response_text, rfn, host_ref,
  recovered, created_at, sent_at, completed_at`;

/** What has been given back, or may have been, on the purchase row `t`. */
const REFUNDED = `
  (SELECT COALESCE(SUM(COALESCE(r.approved_cents, r.amount_cents)), 0)::int
   FROM eftpos_transactions r
   WHERE r.original_txn_id = t.eftpos_txn_id AND r.status IN ('created', 'sent', 'unknown', 'approved'))`;

/** Card payments on the row `t` that still count towards an unsaved sale. */
const IS_PART = `
  t.status = 'approved' AND t.sale_id IS NULL AND t.cart_snapshot IS NOT NULL
  AND t.approved_cents > ${REFUNDED}`;

/** 16 characters: time to the millisecond, then random, so it can't repeat. */
export function generateTxnRef(): string {
  const time = Date.now().toString(36).toUpperCase().padStart(9, '0');
  return time + randomBytes(4).toString('hex').toUpperCase().slice(0, 7);
}

function isUniqueViolation(error: any, constraint: string): boolean {
  return error?.code === '23505' && error?.constraint === constraint;
}

function openPaymentError(): CustomError {
  return new CustomError(
    'This till has an unfinished card payment. Check its result before starting another.',
    409,
    { code: 'EFTPOS_UNFINISHED' }
  );
}

export class EftposModel extends BaseModel {
  static async getConfig(terminalId: string): Promise<EftposConfig | null> {
    const result = await this.query<EftposConfig>(
      `SELECT terminal_id, store_id, eftpos_enabled, eftpos_host, eftpos_port, eftpos_receipt_mode, eftpos_tipping
       FROM terminals WHERE terminal_id = $1`,
      [terminalId]
    );
    return result.rows[0] || null;
  }

  static async updateConfig(
    terminalId: string,
    config: { enabled: boolean; host: string; port: number; receiptMode: ReceiptMode; tipping: boolean }
  ): Promise<void> {
    await this.query(
      `UPDATE terminals
       SET eftpos_enabled = $2, eftpos_host = $3, eftpos_port = $4, eftpos_receipt_mode = $5, eftpos_tipping = $6
       WHERE terminal_id = $1`,
      [terminalId, config.enabled, config.host, config.port, config.receiptMode, config.tipping]
    );
  }

  static async findById(id: string): Promise<EftposTransaction | null> {
    const result = await this.query<EftposTransaction>(
      `SELECT ${COLUMNS} FROM eftpos_transactions WHERE eftpos_txn_id = $1`, [id]
    );
    return result.rows[0] || null;
  }

  static async findByClientRequestId(id: string): Promise<EftposTransaction | null> {
    const result = await this.query<EftposTransaction>(
      `SELECT ${COLUMNS} FROM eftpos_transactions WHERE client_request_id = $1`, [id]
    );
    return result.rows[0] || null;
  }

  static async findOpen(terminalId: string): Promise<EftposTransaction | null> {
    const result = await this.query<EftposTransaction>(
      `SELECT ${COLUMNS} FROM eftpos_transactions WHERE terminal_id = $1 AND status = ANY($2)`,
      [terminalId, OPEN_STATUSES]
    );
    return result.rows[0] || null;
  }

  /**
   * Approved payments and refunds that are not in the sales records yet.
   * A purchase that was refunded in full no longer needs a sale.
   */
  static async findApprovedWithoutSale(terminalId: string): Promise<EftposTransaction[]> {
    const result = await this.query<EftposTransaction>(
      `SELECT ${COLUMNS} FROM eftpos_transactions t
       WHERE terminal_id = $1 AND status = 'approved' AND sale_id IS NULL AND cart_snapshot IS NOT NULL
         AND (txn_type = 'R' OR ${REFUNDED} < approved_cents)
       ORDER BY created_at`,
      [terminalId]
    );
    return result.rows;
  }

  /** The card payments made so far for a sale that is not saved yet. */
  static async findParts(saleUid: string): Promise<EftposPart[]> {
    const result = await this.query<EftposPart>(
      `SELECT ${COLUMNS}, t.approved_cents - ${REFUNDED} AS part_cents
       FROM eftpos_transactions t WHERE t.sale_uid = $1 AND ${IS_PART} ORDER BY t.created_at`,
      [saleUid]
    );
    return result.rows;
  }

  /** Sales on this till with some card payments approved and more still to pay. */
  static async findPartPaid(terminalId: string): Promise<PartPaidSale[]> {
    const result = await this.query<PartPaidSale>(
      `SELECT sale_uid, txn_type, currency_code, (ARRAY_AGG(sale_total_cents ORDER BY created_at))[1] AS total_cents,
              SUM(part_cents)::int AS paid_cents
       FROM (SELECT t.*, t.approved_cents - ${REFUNDED} AS part_cents
             FROM eftpos_transactions t WHERE t.terminal_id = $1 AND ${IS_PART}) parts
       GROUP BY sale_uid, txn_type, currency_code
       HAVING SUM(part_cents) < (ARRAY_AGG(sale_total_cents ORDER BY created_at))[1]
       ORDER BY MIN(created_at)`,
      [terminalId]
    );
    return result.rows;
  }

  /** After a card is given back, a "could not save" reason on the sale's other cards no longer applies. */
  static async clearSaleErrors(paymentId: string): Promise<void> {
    await this.query(
      `UPDATE eftpos_transactions SET sale_error = NULL
       WHERE sale_id IS NULL AND eftpos_txn_id <> $1 AND sale_uid = (SELECT sale_uid FROM eftpos_transactions WHERE eftpos_txn_id = $1)`,
      [paymentId]
    );
  }

  static async getSaleSnapshot(id: string): Promise<unknown | null> {
    const result = await this.query(`SELECT cart_snapshot FROM eftpos_transactions WHERE eftpos_txn_id = $1`, [id]);
    return result.rows[0]?.cart_snapshot ?? null;
  }

  static async setSaleError(id: string, message: string): Promise<void> {
    await this.query(
      `UPDATE eftpos_transactions SET sale_error = $2 WHERE eftpos_txn_id = $1 AND sale_id IS NULL`,
      [id, message.slice(0, 500)]
    );
  }

  /** A payment that is unfinished, or approved and not refunded, for this cart. */
  static async findBlockingPayment(saleUid: string): Promise<EftposTransaction | null> {
    const result = await this.query<EftposTransaction>(
      `SELECT ${COLUMNS} FROM eftpos_transactions t
       WHERE sale_uid::text = $1
         AND (status = ANY($2)
              OR (status = 'approved' AND (txn_type = 'R' OR ${REFUNDED} < approved_cents)))
       ORDER BY created_at DESC LIMIT 1`,
      [saleUid.toLowerCase(), OPEN_STATUSES]
    );
    return result.rows[0] || null;
  }

  static async findSaleId(clientSaleId: string): Promise<string | null> {
    const result = await this.query(`SELECT sale_id FROM sales WHERE client_sale_id = $1`, [clientSaleId]);
    return result.rows[0]?.sale_id ?? null;
  }

  static async saleHasPayment(saleId: string): Promise<boolean> {
    const result = await this.query(`SELECT 1 FROM eftpos_transactions WHERE sale_id = $1 LIMIT 1`, [saleId]);
    return result.rows.length > 0;
  }

  /** Card payments of a saved sale, with what can still be refunded on each. */
  static async findForSale(sale: { saleId: string } | { receiptNo: string; storeId: string }) {
    const where = 'saleId' in sale ? 's.sale_id = $1' : 's.receipt_no = $1 AND s.store_id = $2';
    const params = 'saleId' in sale ? [sale.saleId] : [sale.receiptNo, sale.storeId];
    const result = await this.query<EftposTransaction & { receipt_no: string; refundable_cents: number }>(
      `SELECT ${COLUMNS.replace(/\b([a-z_]+)\b/g, 't.$1')}, s.receipt_no,
              CASE WHEN t.txn_type = 'P' AND t.status = 'approved' AND t.rfn IS NOT NULL
                   THEN GREATEST(0, t.approved_cents - ${REFUNDED}) ELSE 0 END AS refundable_cents
       FROM eftpos_transactions t JOIN sales s ON s.sale_id = t.sale_id
       WHERE ${where} ORDER BY t.created_at`,
      params
    );
    return result.rows;
  }

  /** Items that earlier card refunds of this sale already took back. */
  static async findReturnedItems(saleId: string) {
    const result = await this.query<{ product_id: string; unit_price: number; qty: number }>(
      `SELECT si.product_id, si.unit_price::float AS unit_price, SUM(si.qty)::float AS qty
       FROM sale_items si
       WHERE si.is_return AND si.sale_id IN (
         SELECT r.sale_id FROM eftpos_transactions r
         JOIN eftpos_transactions p ON p.eftpos_txn_id = r.original_txn_id
         WHERE p.sale_id = $1 AND r.status = 'approved')
       GROUP BY si.product_id, si.unit_price`,
      [saleId]
    );
    return result.rows;
  }

  static async createPurchase(p: NewPurchase): Promise<EftposTransaction> {
    try {
      const result = await this.query<EftposTransaction>(
        `INSERT INTO eftpos_transactions
           (client_request_id, store_id, terminal_id, cashier_id, txn_ref, txn_type,
            amount_cents, sale_total_cents, currency_code, sale_uid, cart_snapshot)
         VALUES ($1, $2, $3, $4, $5, 'P', $6, $7, $8, $9, $10)
         RETURNING ${COLUMNS}`,
        [p.clientRequestId, p.config.store_id, p.config.terminal_id, p.cashierId, generateTxnRef(),
          p.amountCents, p.saleTotalCents, p.currencyCode, p.saleUid,
          JSON.stringify(p.sale)]
      );
      return result.rows[0];
    } catch (error) {
      if (isUniqueViolation(error, 'uq_eftpos_one_open_per_terminal')) throw openPaymentError();
      throw error;
    }
  }

  static async createRefund(r: NewRefund): Promise<EftposTransaction> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      // Locking the original stops two refunds from both passing the check below
      const found = await client.query(
        `SELECT * FROM eftpos_transactions WHERE eftpos_txn_id = $1 FOR UPDATE`, [r.originalTxnId]
      );
      const original = found.rows[0];
      if (!original || original.store_id !== r.config.store_id) {
        throw new CustomError('Original card payment not found', 404);
      }
      if (original.txn_type !== 'P' || original.status !== 'approved') {
        throw new CustomError('Only an approved card payment can be refunded', 409);
      }
      if (!original.rfn) {
        throw new CustomError('This payment has no refund reference from the bank, so it cannot be refunded here', 409);
      }
      if (original.sale_id && !r.sale) {
        throw new CustomError('Add the returned items to the cart to refund this sale', 400);
      }
      if (!original.sale_id && r.sale) {
        throw new CustomError('This card payment was never saved as a sale', 409);
      }
      const used = await client.query(
        `SELECT COALESCE(SUM(COALESCE(approved_cents, amount_cents)), 0)::int AS cents
         FROM eftpos_transactions
         WHERE original_txn_id = $1 AND txn_type = 'R' AND status IN ('created', 'sent', 'unknown', 'approved')`,
        [r.originalTxnId]
      );
      const refundable = original.approved_cents - used.rows[0].cents;
      if (r.amountCents > refundable) {
        throw new CustomError(`Only ${(Math.max(0, refundable) / 100).toFixed(2)} of this payment can still be refunded`, 409);
      }
      if (!original.sale_id && r.amountCents !== refundable) {
        throw new CustomError('A payment without a saved sale can only be refunded in full', 409);
      }
      const result = await client.query(
        `INSERT INTO eftpos_transactions
           (client_request_id, store_id, terminal_id, cashier_id, txn_ref, txn_type,
            amount_cents, sale_total_cents, currency_code, sale_uid, original_txn_id, rfn, cart_snapshot)
         VALUES ($1, $2, $3, $4, $5, 'R', $6, $12, $7, $8, $9, $10, $11)
         RETURNING ${COLUMNS}`,
        [r.clientRequestId, r.config.store_id, r.config.terminal_id, r.cashierId, generateTxnRef(),
          r.amountCents, original.currency_code, r.saleUid, r.originalTxnId, original.rfn,
          r.sale ? JSON.stringify(r.sale) : null, r.saleTotalCents]
      );
      await client.query('COMMIT');
      return result.rows[0];
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      if (isUniqueViolation(error, 'uq_eftpos_one_open_per_terminal')) throw openPaymentError();
      throw error;
    } finally {
      client.release();
    }
  }

  /** Must be saved before the request is written to the socket. */
  static async markSent(id: string): Promise<void> {
    const result = await this.query(
      `UPDATE eftpos_transactions SET status = 'sent', sent_at = NOW()
       WHERE eftpos_txn_id = $1 AND status = 'created'`, [id]
    );
    if (result.rowCount !== 1) throw new Error('Payment is no longer waiting to be sent');
  }

  /** Closes a payment without a Linkly result. Never touches a finished payment. */
  static async markUnfinished(id: string, status: 'not_sent' | 'unknown', reason: string): Promise<void> {
    await this.query(
      `UPDATE eftpos_transactions
       SET status = $2, response_text = $3, completed_at = CASE WHEN $2 = 'not_sent' THEN NOW() END
       WHERE eftpos_txn_id = $1 AND status IN ('created', 'sent', 'unknown')`,
      [id, status, reason.slice(0, 250)]
    );
  }

  /** Saves Linkly's result. The status check makes a repeated call harmless. */
  static async saveResult(id: string, result: TransactionResult, recovered: boolean): Promise<void> {
    const status: EftposStatus = result.success
      ? 'approved'
      : result.responseCode === 'TO' ? 'timed_out' : 'declined';
    await this.query(
      `UPDATE eftpos_transactions SET
         status = $2,
         response_code = $3, response_text = $4,
         approved_cents = CASE WHEN $2 = 'approved' THEN $5::int END,
         tip_cents = $6, surcharge_cents = $7, final_total_cents = $8,
         -- A refund keeps the purchase's RFN it was created with
         rfn = COALESCE(CASE WHEN txn_type = 'P' THEN $9 END, rfn),
         host_ref = $10, host_response_code = $11, host_response_text = $12,
         auth_code = $13, stan = $14, card_type = $15, pad = $16,
         recovered = $17, completed_at = NOW()
       WHERE eftpos_txn_id = $1 AND status IN ('created', 'sent', 'unknown')`,
      [id, status, result.responseCode, result.responseText, result.amountCents,
        result.tipCents, result.surchargeCents, result.finalTotalCents,
        result.pad.RFN ?? null, result.pad.REF ?? null, result.pad.HRC ?? null, result.pad.HRT ?? null,
        result.authCode || null, result.stan || null, result.cardType || null,
        JSON.stringify(result.pad), recovered]
    );
  }

  /** A manager's decision when Linkly can't tell us what happened. */
  static async resolveManually(id: string, approved: boolean, userId: string, note: string): Promise<boolean> {
    const result = await this.query(
      `UPDATE eftpos_transactions SET
         status = $2, approved_cents = CASE WHEN $2 = 'approved' THEN amount_cents END,
         resolved_by = $3, resolution_note = $4, completed_at = NOW()
       WHERE eftpos_txn_id = $1 AND status = 'unknown'`,
      [id, approved ? 'approved' : 'declined', userId, note]
    );
    return result.rowCount === 1;
  }

  static async addReceipt(id: string, type: string, text: string): Promise<void> {
    await this.query(
      `INSERT INTO eftpos_receipts (eftpos_txn_id, receipt_type, receipt_text) VALUES ($1, $2, $3)`,
      [id, type, text]
    );
  }

  static async getReceipts(id: string): Promise<EftposReceipt[]> {
    const result = await this.query<EftposReceipt>(
      `SELECT receipt_id, receipt_type, receipt_text, created_at, printed_at
       FROM eftpos_receipts WHERE eftpos_txn_id = $1 ORDER BY receipt_id`, [id]
    );
    return result.rows;
  }

  /** True for the first caller only, so two screens don't print the same receipt. */
  static async claimReceiptPrint(id: string, receiptId: string): Promise<boolean> {
    const result = await this.query(
      `UPDATE eftpos_receipts SET printed_at = NOW()
       WHERE eftpos_txn_id = $1 AND receipt_id = $2 AND printed_at IS NULL`, [id, receiptId]
    );
    return result.rowCount === 1;
  }

  /** Payments settled by a lookup whose result still has to be shown and printed. */
  static async findRecoveredUnprinted(terminalId: string): Promise<EftposTransaction[]> {
    const result = await this.query<EftposTransaction>(
      `SELECT ${COLUMNS} FROM eftpos_transactions t
       WHERE terminal_id = $1 AND recovered AND completed_at > NOW() - INTERVAL '1 day'
         AND EXISTS (SELECT 1 FROM eftpos_receipts r WHERE r.eftpos_txn_id = t.eftpos_txn_id AND r.printed_at IS NULL)
       ORDER BY created_at`,
      [terminalId]
    );
    return result.rows;
  }

  static async addMessage(id: string | null, direction: 'sent' | 'received', message: string): Promise<void> {
    await this.query(
      `INSERT INTO eftpos_messages (eftpos_txn_id, direction, message) VALUES ($1, $2, $3)`,
      [id, direction, message]
    );
  }
}
