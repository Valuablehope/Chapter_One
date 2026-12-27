import { useState } from 'react';
import Button from '../ui/Button';
import { eftposService, errorMessage, fromCents, SaleCardPayment } from '../../services/eftposService';

interface Props {
  /** What is still to be refunded. One card may cover only a part of it. */
  amountCents: number;
  selected: SaleCardPayment | null;
  onSelect: (payment: SaleCardPayment | null) => void;
}

/** Finds the original card payment, which the bank needs for a refund. */
export default function RefundPicker({ amountCents, selected, onSelect }: Props) {
  const [receiptNo, setReceiptNo] = useState('');
  const [found, setFound] = useState<SaleCardPayment[]>([]);
  const [message, setMessage] = useState('');

  const search = async () => {
    onSelect(null);
    setFound([]);
    setMessage('');
    try {
      const all = await eftposService.findForSale({ receipt_no: receiptNo.trim() });
      const usable = all.filter((p) => p.refundable_cents > 0);
      setFound(usable);
      if (usable.length === 1) onSelect(usable[0]);
      if (!all.length) setMessage('No card terminal payment was found for that receipt');
      else if (!usable.length) {
        setMessage('Everything on that receipt is already refunded');
      }
    } catch (error) {
      setMessage(errorMessage(error, 'The receipt could not be looked up'));
    }
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs font-semibold text-gray-700">
        Original receipt number
        <div className="mt-1.5 flex gap-2">
          <input
            value={receiptNo}
            onChange={(e) => setReceiptNo(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void search(); } }}
            placeholder="20261226-0001"
            autoFocus
            className="flex-1 rounded-lg border border-gray-200 px-3 py-2.5 text-sm"
          />
          <Button size="sm" variant="outline" disabled={!receiptNo.trim()} onClick={search}>Find</Button>
        </div>
      </label>
      {message && <p role="alert" className="text-xs text-red-700">{message}</p>}
      {found.map((p) => (
        <label key={p.eftpos_txn_id} className="flex items-center gap-2 rounded-lg border border-gray-200 p-2 text-sm">
          <input type="radio" checked={selected?.eftpos_txn_id === p.eftpos_txn_id} onChange={() => onSelect(p)} />
          Card payment of {fromCents(p.amount_cents)}, {fromCents(p.refundable_cents)} can be refunded
        </label>
      ))}
      {selected && selected.refundable_cents < amountCents && (
        <p role="alert" className="text-xs text-amber-800">
          Only {fromCents(selected.refundable_cents)} can go back to this card. You choose where the other {fromCents(amountCents - selected.refundable_cents)} goes next. Check that this is the right receipt.
        </p>
      )}
    </div>
  );
}
