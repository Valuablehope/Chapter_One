import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { eftposService, EftposTransaction, fromCents, PartPaidSale, PAYMENT_CLOSED, useEftposEnabled } from '../../services/eftposService';
import { printCardReceipt } from '../../utils/printCardReceipt';
import { useTranslation } from '../../i18n/I18nContext';
import CardCheckout from './CardCheckout';

const POLL_MS = 15_000;

/** Shown on every page of a Linkly till while a card payment needs someone. */
export default function EftposNotice() {
  const { t } = useTranslation();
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
            const text = t(`eftpos.interrupted_${txn.txn_type}_${txn.status === 'approved' ? 'approved' : 'not_approved'}`, { amount: fromCents(txn.amount_cents) });
            if (txn.status === 'approved') toast.success(text, { duration: 10_000 });
            else toast.error(text, { duration: 10_000 });
          }
          if (!(await printCardReceipt(receipt.receipt_text))) toast.error(t('eftpos.reprint_hint'));
        }
      }
    } catch { /* the next check tries again */ }
  }, [t]);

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
            {t(`eftpos.${txn.status === 'approved' ? 'unsaved' : 'unconfirmed'}_${txn.txn_type}`, { amount: fromCents(txn.amount_cents) })}
          </span>
          <button onClick={() => setOpen({ saleUid: txn.sale_uid, paymentId: txn.eftpos_txn_id })} className="text-xs font-semibold text-red-700 underline underline-offset-2">
            {t('eftpos.open')}
          </button>
        </div>
      ))}
      {partPaid.map((sale) => (
        <div key={sale.sale_uid} role="alert" className="flex items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2">
          <span className="flex items-center gap-2 text-sm font-medium text-amber-900">
            <ExclamationTriangleIcon className="h-4 w-4 flex-shrink-0" />
            {t(`eftpos.part_paid_${sale.txn_type}`, { paid: fromCents(sale.paid_cents), total: fromCents(sale.total_cents) })}
          </span>
          <button onClick={() => setOpen({ saleUid: sale.sale_uid })} className="text-xs font-semibold text-amber-900 underline underline-offset-2">
            {t('eftpos.finish')}
          </button>
        </div>
      ))}
      {open && (
        <CardCheckout
          {...open}
          restMethods={['cash']}
          onSaved={() => { toast.success(t('eftpos.sale_saved')); closeDialog(); }}
          onClose={closeDialog}
        />
      )}
    </>
  );
}
