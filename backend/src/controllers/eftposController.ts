import { Request, Response } from 'express';
import { asyncHandler, CustomError } from '../middleware/errorHandler';
import { EftposModel } from '../models/EftposModel';
import { SaleModel } from '../models/SaleModel';
import { parseSaleInput } from './saleController';
import * as eftpos from '../services/linkly/eftposService';

function operatorOf(req: Request): eftpos.Operator {
  if (!req.user) throw new CustomError('User not authenticated', 401);
  return { userId: req.user.userId, username: req.user.username };
}

/** The payment line is written by the backend from the approved amount, never by the screen. */
function parseCardSale(sale: any) {
  return parseSaleInput({ ...sale, payments: [{ method: 'other', amount: 0 }] });
}

export const getConfig = asyncHandler(async (_req: Request, res: Response) => {
  res.json({ success: true, data: await eftpos.getTillConfig() });
});

export const updateConfig = asyncHandler(async (req: Request, res: Response) => {
  const till = await eftpos.getTillConfig();
  const { enabled, host, port, receipt_mode, tipping } = req.body;
  // Changing the address now would send the recovery check to the wrong terminal
  if (await EftposModel.findOpen(till.terminal_id)) {
    throw new CustomError('Finish or resolve the open card payment before changing these settings', 409);
  }
  if (!enabled) {
    const { approved_without_sale, part_paid } = await eftpos.getAttention();
    if (approved_without_sale.length || part_paid.length) {
      throw new CustomError('A sale on this till is paid by card but not finished. Finish or refund it before turning Linkly off.', 409);
    }
  }
  await EftposModel.updateConfig(till.terminal_id, { enabled, host, port, receiptMode: receipt_mode, tipping });
  res.json({ success: true, data: await eftpos.getTillConfig() });
});

export const testTerminal = asyncHandler(async (_req: Request, res: Response) => {
  res.json({ success: true, data: await eftpos.testTerminal() });
});

export const startPurchase = asyncHandler(async (req: Request, res: Response) => {
  const { client_request_id, amount_cents, sale_total_cents, sale_uid, sale } = req.body;
  const data = await eftpos.startPurchase({
    clientRequestId: client_request_id,
    amountCents: amount_cents,
    saleTotalCents: sale_total_cents,
    saleUid: sale_uid,
    sale: sale ? parseCardSale(sale) : undefined,
  }, operatorOf(req));
  res.status(202).json({ success: true, data });
});

export const startRefund = asyncHandler(async (req: Request, res: Response) => {
  const { client_request_id, original_txn_id, amount_cents, sale_total_cents, sale_uid, sale } = req.body;
  const data = await eftpos.startRefund({
    clientRequestId: client_request_id,
    originalTxnId: original_txn_id,
    amountCents: amount_cents,
    saleTotalCents: sale_total_cents,
    saleUid: sale_uid,
    sale: sale ? parseCardSale(sale) : undefined,
  }, operatorOf(req));
  res.status(202).json({ success: true, data });
});

export const getPayment = asyncHandler(async (req: Request, res: Response) => {
  res.json({ success: true, data: await eftpos.getPayment(req.params.id) });
});

export const pressKey = asyncHandler(async (req: Request, res: Response) => {
  eftpos.pressKey(req.params.id, req.body.key, req.body.data);
  res.json({ success: true });
});

export const getAttention = asyncHandler(async (_req: Request, res: Response) => {
  res.json({ success: true, data: await eftpos.getAttention() });
});

/** What was already paid by card for this cart: checked before charging it again. */
export const findForCart = asyncHandler(async (req: Request, res: Response) => {
  const [cart, latest] = await Promise.all([
    eftpos.getCart(req.params.saleUid),
    EftposModel.findBlockingPayment(req.params.saleUid),
  ]);
  res.json({ success: true, data: { ...cart, latest } });
});

/** The rest of a split payment, in cash or by voucher. */
export const finishCart = asyncHandler(async (req: Request, res: Response) => {
  const sale = await eftpos.finishCart({
    saleUid: req.params.saleUid, method: req.body.method, amountCents: req.body.amount_cents,
  }, operatorOf(req));
  res.json({ success: true, data: sale });
});

/** Card payments of a saved sale, by sale ID or by the number on its receipt. */
export const findForSale = asyncHandler(async (req: Request, res: Response) => {
  const { sale_id, receipt_no } = req.query as Record<string, string | undefined>;
  if (sale_id) {
    res.json({ success: true, data: await EftposModel.findForSale({ saleId: sale_id }) });
    return;
  }
  const store = await SaleModel.getDefaultStore();
  if (!store || !receipt_no) throw new CustomError('Enter a receipt number', 400);
  res.json({ success: true, data: await EftposModel.findForSale({ receiptNo: receipt_no, storeId: store.store_id }) });
});

export const getReturned = asyncHandler(async (req: Request, res: Response) => {
  res.json({ success: true, data: await EftposModel.findReturnedItems(req.params.id) });
});

export const saveSale = asyncHandler(async (req: Request, res: Response) => {
  await eftpos.retrySale(req.params.id);
  res.json({ success: true, data: await eftpos.getPayment(req.params.id) });
});

export const claimReceiptPrint = asyncHandler(async (req: Request, res: Response) => {
  res.json({ success: true, data: { print: await EftposModel.claimReceiptPrint(req.params.id, req.params.receiptId) } });
});

export const recover = asyncHandler(async (_req: Request, res: Response) => {
  res.json({ success: true, data: await eftpos.recoverUnfinished() });
});

export const resolve = asyncHandler(async (req: Request, res: Response) => {
  const done = await EftposModel.resolveManually(
    req.params.id, req.body.outcome === 'approved', operatorOf(req).userId, req.body.note
  );
  if (!done) throw new CustomError('Only a payment with an unknown result can be resolved by hand', 409);
  await eftpos.saveSale(req.params.id);
  res.json({ success: true, data: await EftposModel.findById(req.params.id) });
});
