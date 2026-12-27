import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { PrinterIcon } from '@heroicons/react/24/outline';
import { eftposService, errorMessage, fromCents, SaleCardPayment } from '../../services/eftposService';
import { printCardReceipt } from '../../utils/printCardReceipt';

/** Card terminal details of a saved sale. Shows nothing for other sales. */
export default function SaleCardPayments({ saleId }: { saleId: string }) {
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
      if (!receipts.length) { toast.error('The terminal sent no receipt for this payment'); return; }
      for (const receipt of receipts) {
        if (!(await printCardReceipt(`*** DUPLICATE ***\r\n${receipt.receipt_text}`))) toast.error('The card receipt didn’t print');
      }
    } catch (error) {
      toast.error(errorMessage(error, 'The card receipt could not be loaded'));
    }
  };

  return (
    <>
      {payments.map((p) => (
        <div key={p.eftpos_txn_id} className="mt-2 flex items-center justify-between rounded border border-gray-200 p-2 text-xs text-gray-600">
          <div>
            <p className="font-semibold text-gray-800">Card terminal {p.txn_type === 'R' ? 'refund' : 'payment'}: {p.currency_code} {fromCents(p.amount_cents)}</p>
            <p>Reference {p.host_ref || p.txn_ref}{p.txn_type === 'P' && ` · ${fromCents(p.refundable_cents)} can be refunded`}</p>
          </div>
          <button onClick={() => reprint(p.eftpos_txn_id)} className="flex items-center gap-1 font-semibold text-secondary-600">
            <PrinterIcon className="h-4 w-4" /> Reprint card receipt
          </button>
        </div>
      ))}
    </>
  );
}
