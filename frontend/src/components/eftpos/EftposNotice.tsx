import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { eftposService, EftposTransaction, fromCents, PartPaidSale, PAYMENT_CLOSED, useEftposEnabled } from '../../services/eftposService';
import { printCardReceipt } from '../../utils/printCardReceipt';
import CardCheckout from './CardCheckout';

const POLL_MS = 15_000;

/** Shown on every page of a Linkly till while a card payment needs someone. */
export default function EftposNotice() {
  const enabled = useEftposEnabled();
  const [waiting, setWaiting] = useState<EftposTransaction[]>([]);
  const [partPaid, setPartPaid] = useState<PartPaidSale[]>([]);
  const [open, setOpen] = useState<{ saleUid: string; paymentId?: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const attention = await eftposService.getAttention();
      setWaiting([...(attention.unfinished ? [attention.unfinished] : []), ...attention.approved_without_sale]);
      setPartPaid(attention.part_paid);
      for (const txn of attention.recovered) {
        const { receipts } = await eftposService.getPayment(txn.eftpos_txn_id);
        let announced = false;
        for (const receipt of receipts) {
          if (receipt.printed_at || !(await eftposService.claimReceiptPrint(txn.eftpos_txn_id, receipt.receipt_id))) continue;
          if (!announced) {
            announced = true;
            const text = `Interrupted card ${txn.txn_type === 'R' ? 'refund' : 'payment'} of ${fromCents(txn.amount_cents)}: ${txn.status === 'approved' ? 'approved' : 'not approved'}`;
            if (txn.status === 'approved') toast.success(text, { duration: 10_000 });
            else toast.error(text, { duration: 10_000 });
          }
          if (!(await printCardReceipt(receipt.receipt_text))) toast.error('The card receipt didn’t print. Reprint it from Sales Management.');
        }
      }
    } catch { /* the next check tries again */ }
  }, []);

  useEffect(() => {
    if (!enabled) { setWaiting([]); setPartPaid([]); return; }
    void load();
    const timer = setInterval(load, POLL_MS);
    window.addEventListener(PAYMENT_CLOSED, load);
    return () => { clearInterval(timer); window.removeEventListener(PAYMENT_CLOSED, load); };
  }, [enabled, load]);

  const closeDialog = () => setOpen(null);

  return (
    <>
      {waiting.map((txn) => (
        <div key={txn.eftpos_txn_id} role="alert" className="flex items-center justify-between gap-3 border-b border-red-200 bg-red-50 px-4 py-2">
          <span className="flex items-center gap-2 text-sm font-medium text-red-800">
            <ExclamationTriangleIcon className="h-4 w-4 flex-shrink-0" />
            {txn.status === 'approved'
              ? `Card ${txn.txn_type === 'R' ? 'refund' : 'payment'} of ${fromCents(txn.amount_cents)} was approved, but the sale isn’t saved.`
              : `Card ${txn.txn_type === 'R' ? 'refund' : 'payment'} of ${fromCents(txn.amount_cents)} isn’t confirmed. Don’t charge again.`}
          </span>
          <button onClick={() => setOpen({ saleUid: txn.sale_uid, paymentId: txn.eftpos_txn_id })} className="text-xs font-semibold text-red-700 underline underline-offset-2">
            Open
          </button>
        </div>
      ))}
      {partPaid.map((sale) => (
        <div key={sale.sale_uid} role="alert" className="flex items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2">
          <span className="flex items-center gap-2 text-sm font-medium text-amber-900">
            <ExclamationTriangleIcon className="h-4 w-4 flex-shrink-0" />
            {fromCents(sale.paid_cents)} of {fromCents(sale.total_cents)} is {sale.txn_type === 'R' ? 'refunded to' : 'paid by'} card. The sale isn’t finished.
          </span>
          <button onClick={() => setOpen({ saleUid: sale.sale_uid })} className="text-xs font-semibold text-amber-900 underline underline-offset-2">
            Finish
          </button>
        </div>
      ))}
      {open && (
        <CardCheckout
          {...open}
          restMethods={['cash']}
          onSaved={() => { toast.success('The sale is saved'); closeDialog(); }}
          onClose={closeDialog}
        />
      )}
    </>
  );
}
