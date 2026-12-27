import { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { CreditCardIcon, MinusIcon, PlusIcon } from '@heroicons/react/24/outline';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import { useTranslation } from '../../i18n/I18nContext';
import { Sale, saleService } from '../../services/saleService';
import type { StoreSettings } from '../../services/storeService';
import { eftposService, errorMessage, fromCents, newId, SaleCardPayment, toCents } from '../../services/eftposService';
import { computeLineAmounts, discountAndGrand, roundMoney } from '../../utils/saleTotals';
import CardCheckout from './CardCheckout';

interface Props {
  settings: StoreSettings | null;
  formatCurrency: (amount: number) => string;
  /** Whether a part that can't go back to a card may be given in cash */
  allowCash: boolean;
  onClose: () => void;
}

interface Found {
  sale: Sale;
  cards: SaleCardPayment[];
  /** Per line of the sale: how many were refunded before */
  returned: number[];
}

/** Refunds a paid restaurant order, or some of its items, to the card it was paid with. */
export default function RestaurantRefund({ settings, formatCurrency, allowCash, onClose }: Props) {
  const { t } = useTranslation();
  const [receiptNo, setReceiptNo] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<Found | null>(null);
  const [card, setCard] = useState<SaleCardPayment | null>(null);
  const [qty, setQty] = useState<number[]>([]);
  // Kept for the whole refund, so trying again can't refund twice
  const saleUid = useRef(newId());
  const [paymentId, setPaymentId] = useState<string | null>(null);

  const search = async () => {
    setBusy(true);
    setMessage('');
    setFound(null);
    setCard(null);
    saleUid.current = newId();
    try {
      const all = await eftposService.findForSale({ receipt_no: receiptNo.trim() });
      const cards = all.filter((p) => p.refundable_cents > 0);
      if (!cards.length) {
        setMessage(t(all.length ? 'eftpos.all_refunded' : 'eftpos.no_payment_found'));
        return;
      }
      const [sale, earlier] = await Promise.all([
        saleService.getSaleById(cards[0].sale_id!),
        eftposService.getReturned(cards[0].sale_id!),
      ]);
      const left = earlier.map((r) => ({ ...r }));
      const returned = sale.items.map((item) => {
        const match = left.find((r) => r.product_id === item.product_id && toCents(r.unit_price) === toCents(Number(item.unit_price)));
        const count = match ? Math.min(match.qty, Number(item.qty)) : 0;
        if (match) match.qty -= count;
        return count;
      });
      setFound({ sale, cards, returned });
      setQty(sale.items.map(() => 0));
      setCard(cards[0]);
    } catch (error) {
      setMessage(errorMessage(error, t('eftpos.lookup_failed')));
    } finally {
      setBusy(false);
    }
  };

  // The same steps as the backend, which refuses the refund when its own total differs
  const mode = settings?.tax_inclusive ? 'inclusive' : 'exclusive';
  const sale = found?.sale;
  const goods = roundMoney((sale?.items ?? []).reduce(
    (sum, item, i) => sum + computeLineAmounts(qty[i] ?? 0, Number(item.unit_price), Number(item.tax_rate), mode).line_total, 0));
  const discountRate = Number(sale?.discount_rate ?? 0);
  const afterDiscount = discountAndGrand(goods, discountRate).grandTotal;
  const feeRate = sale?.restaurant_service_fee_enabled ? Number(sale.restaurant_service_fee_rate ?? 0) : 0;
  const fee = roundMoney(afterDiscount * (feeRate / 100));
  const cents = toCents(afterDiscount + fee);
  const cardCents = card ? Math.min(cents, card.refundable_cents) : 0;
  const room = (i: number) => Math.max(0, Number(sale!.items[i].qty) - found!.returned[i]);

  const start = async () => {
    if (!sale || !card) return;
    setBusy(true);
    try {
      const payment = await eftposService.startRefund(card.eftpos_txn_id, saleUid.current, cardCents, cents, {
        customer_id: sale.customer?.customer_id,
        discount_rate: discountRate || undefined,
        items: sale.items.flatMap((item, i) => (qty[i] > 0 ? [{
          product_id: item.product_id,
          qty: qty[i],
          unit_price: Number(item.unit_price),
          tax_rate: Number(item.tax_rate) || 0,
          is_return: true,
        }] : [])),
        restaurant_context: {
          order_type: sale.restaurant_order_type ?? 'takeaway',
          table_number: sale.restaurant_table_number ?? undefined,
          guest_count: sale.restaurant_guest_count ?? undefined,
          seated_at: new Date().toISOString(),
          checkout_at: new Date().toISOString(),
          service_fee_enabled: feeRate > 0,
          service_fee_rate: feeRate,
          service_fee_amount: fee,
          subtotal_before_service: afterDiscount,
          notes: sale.receipt_no,
        },
      });
      setPaymentId(payment.eftpos_txn_id);
    } catch (error) {
      toast.error(errorMessage(error, t('eftpos.refund_start_failed')));
      // The answer may have been lost after the refund began
      const cart = await eftposService.getCart(saleUid.current).catch(() => null);
      if (cart?.latest) setPaymentId(cart.latest.eftpos_txn_id);
    } finally {
      setBusy(false);
    }
  };

  /** Back to the items when nothing was refunded. Otherwise the notice bar keeps an unfinished refund. */
  const checkoutClosed = async () => {
    const cart = await eftposService.getCart(saleUid.current).catch(() => null);
    if (cart && !cart.latest) setPaymentId(null);
    else onClose();
  };

  if (paymentId) {
    return (
      <CardCheckout
        saleUid={saleUid.current}
        paymentId={paymentId}
        restMethods={allowCash ? ['cash'] : []}
        onSaved={(saved) => { toast.success(t('eftpos.refund_saved', { receipt: saved.receipt_no }), { duration: 8_000 }); onClose(); }}
        onClose={() => void checkoutClosed()}
      />
    );
  }

  return (
    <Modal isOpen onClose={() => { if (!busy) onClose(); }} title={t('eftpos.restaurant_refund')} size="md">
      <div className="space-y-4" data-testid="restaurant-refund">
        <label className="block text-xs font-semibold text-gray-700">
          {t('eftpos.original_receipt')}
          <div className="mt-1.5 flex gap-2">
            <input
              value={receiptNo}
              onChange={(e) => setReceiptNo(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && receiptNo.trim() && !busy) { e.preventDefault(); void search(); } }}
              placeholder="20261226-0001"
              autoFocus
              className="flex-1 rounded-lg border border-gray-200 px-3 py-2.5 text-sm"
            />
            <Button size="sm" variant="outline" disabled={!receiptNo.trim() || busy} onClick={search}>{t('eftpos.find')}</Button>
          </div>
        </label>
        {message && <p role="alert" className="text-sm text-red-700">{message}</p>}

        {found && sale && (
          <>
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-gray-700">{t('eftpos.items_to_refund')}</p>
              <Button size="xs" variant="outline" onClick={() => setQty(sale.items.map((_, i) => room(i)))}>{t('eftpos.all_items')}</Button>
            </div>
            <ul className="max-h-64 divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-200">
              {sale.items.map((item, i) => (
                <li key={item.sale_item_id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-gray-900">{item.product_name}</p>
                    <p className="text-xs text-gray-500">
                      {formatCurrency(Number(item.unit_price))} · {t(found.returned[i] ? 'eftpos.sold_returned' : 'eftpos.sold', { qty: Number(item.qty), returned: found.returned[i] })}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      aria-label={t('eftpos.less', { item: item.product_name ?? '' })}
                      disabled={qty[i] <= 0}
                      onClick={() => setQty((all) => all.map((q, j) => (j === i ? Math.max(0, q - 1) : q)))}
                      className="rounded-lg border border-gray-200 p-2 disabled:opacity-30"
                    ><MinusIcon className="h-4 w-4" /></button>
                    <span className="w-8 text-center font-bold tabular-nums">{qty[i]}</span>
                    <button
                      aria-label={t('eftpos.more', { item: item.product_name ?? '' })}
                      disabled={qty[i] >= room(i)}
                      onClick={() => setQty((all) => all.map((q, j) => (j === i ? Math.min(room(i), q + 1) : q)))}
                      className="rounded-lg border border-gray-200 p-2 disabled:opacity-30"
                    ><PlusIcon className="h-4 w-4" /></button>
                  </div>
                </li>
              ))}
            </ul>

            <div className="space-y-1 text-sm">
              {fee > 0 && <div className="flex justify-between text-gray-600"><span>{t('eftpos.service_fee')}</span><span>{formatCurrency(fee)}</span></div>}
              <div className="flex justify-between text-base font-bold text-gray-900"><span>{t('eftpos.refund_total')}</span><span>{formatCurrency(cents / 100)}</span></div>
              {Number(sale.delivery_charge) > 0 && <p className="text-xs text-gray-500">{t('eftpos.delivery_not_included')}</p>}
            </div>

            {found.cards.length > 1 && found.cards.map((p) => (
              <label key={p.eftpos_txn_id} className="flex items-center gap-2 rounded-lg border border-gray-200 p-2 text-sm">
                <input type="radio" checked={card?.eftpos_txn_id === p.eftpos_txn_id} onChange={() => setCard(p)} />
                {t('eftpos.can_refund', { amount: fromCents(p.amount_cents), refundable: fromCents(p.refundable_cents) })}
              </label>
            ))}
            {card && cents > card.refundable_cents && (
              <p role="alert" className="text-xs text-amber-800">
                {t('eftpos.only_part', { amount: fromCents(card.refundable_cents), rest: fromCents(cents - card.refundable_cents) })}
              </p>
            )}
            <Button className="w-full" isLoading={busy} disabled={!card || cents <= 0} leftIcon={<CreditCardIcon className="h-5 w-5" />} onClick={start}>
              {t('eftpos.refund_to_card_amount', { amount: fromCents(cardCents) })}
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}
