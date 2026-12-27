import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { PrinterIcon } from '@heroicons/react/24/outline';
import { eftposService, errorMessage, fromCents, SaleCardPayment } from '../../services/eftposService';
import { useTranslation } from '../../i18n/I18nContext';
import { printCardReceipt } from '../../utils/printCardReceipt';

/** Card terminal details of a saved sale. Shows nothing for other sales. */
export default function SaleCardPayments({ saleId }: { saleId: string }) {
  const { t } = useTranslation();
  const [payments, setPayments] = useState<SaleCardPayment[]>([]);

  useEffect(() => {
    let current = true;
    setPayments([]);
    eftposService.findForSale({ sale_id: saleId })
      .then((found) => { if (current) setPayments(found); })
      .catch(() => undefined);
    return () => { current = false; };
  }, [saleId]);

  const reprint = async (id: string) => {
    try {
      const { receipts } = await eftposService.getPayment(id);
      if (!receipts.length) { toast.error(t('eftpos.no_receipt')); return; }
      for (const receipt of receipts) {
        if (!(await printCardReceipt(`*** DUPLICATE ***\r\n${receipt.receipt_text}`))) toast.error(t('eftpos.receipt_not_printed'));
      }
    } catch (error) {
      toast.error(errorMessage(error, t('eftpos.receipt_load_failed')));
    }
  };

  return (
    <>
      {payments.map((p) => (
        <div key={p.eftpos_txn_id} className="mt-2 flex items-center justify-between rounded border border-gray-200 p-2 text-xs text-gray-600">
          <div>
            <p className="font-semibold text-gray-800">{t(`eftpos.terminal_${p.txn_type}`, { amount: `${p.currency_code} ${fromCents(p.amount_cents)}` })}</p>
            <p>{t('eftpos.reference', { reference: p.host_ref || p.txn_ref })}{p.txn_type === 'P' && ` · ${t('eftpos.refundable', { amount: fromCents(p.refundable_cents) })}`}</p>
          </div>
          <button onClick={() => reprint(p.eftpos_txn_id)} className="flex items-center gap-1 font-semibold text-secondary-600">
            <PrinterIcon className="h-4 w-4" /> {t('eftpos.reprint')}
          </button>
        </div>
      ))}
    </>
  );
}
