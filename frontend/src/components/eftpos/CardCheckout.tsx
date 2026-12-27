import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { BanknotesIcon, CheckCircleIcon, CreditCardIcon, TicketIcon } from '@heroicons/react/24/outline';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import type { Sale } from '../../services/saleService';
import {
  CardCart,
  CardSaleData,
  eftposService,
  errorMessage,
  fromCents,
  newId,
  PAYMENT_CLOSED,
  RestMethod,
  SaleCardPayment,
  toCents,
} from '../../services/eftposService';
import { useAuthStore } from '../../store/authStore';
import CardPaymentDialog from './CardPaymentDialog';
import RefundPicker from './RefundPicker';

interface Props {
  saleUid: string;
  /** A payment that is already running. Left out, the window finds out where the sale stands. */
  paymentId?: string;
  /** Opens the split window before anything is paid */
  start?: { sale: CardSaleData; totalCents: number };
  /** Total on screen, to warn when the cart changed after the first card */
  cartTotalCents?: number;
  /** How the last part may be paid instead of by card */
  restMethods: RestMethod[];
  onSaved: (sale: Sale) => void;
  onClose: () => void;
}

const SHARES = [2, 3, 4];

/**
 * Takes the card payments of one sale: usually one, or several when the bill
 * is split or the bank approves less than was asked. The backend keeps the
 * count, so a part-paid sale survives a restart.
 */
export default function CardCheckout({ saleUid, paymentId, start, cartTotalCents, restMethods, onSaved, onClose }: Props) {
  const role = useAuthStore((s) => s.user?.role);
  const isManager = role === 'manager' || role === 'admin';
  const [activeId, setActiveId] = useState<string | null>(paymentId ?? null);
  const [cart, setCart] = useState<CardCart | null>(null);
  const [amount, setAmount] = useState(start ? '' : null);
  const [shareCents, setShareCents] = useState<number | null>(null);
  const [original, setOriginal] = useState<SaleCardPayment | null>(null);
  const [confirmRefund, setConfirmRefund] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** Shows what is left to pay, a payment that needs attention, or closes when there is neither. */
  const refresh = useCallback(async () => {
    setConfirmRefund(null);
    setOriginal(null);
    try {
      const latest = await eftposService.getCart(saleUid);
      setCart(latest);
      const open = latest.latest && latest.latest.status !== 'approved';
      if (latest.parts.length && latest.remaining_cents > 0 && !open) {
        setActiveId(null);
        setAmount(null);
        return true;
      }
      if (latest.latest) { setActiveId(latest.latest.eftpos_txn_id); return true; }
      setActiveId(null);
      return false;
    } catch (error) {
      toast.error(errorMessage(error, 'The card payments of this sale could not be checked'));
      return false;
    }
  }, [saleUid]);

  useEffect(() => {
    if (!paymentId) void refresh().then((found) => { if (!found && !start) onClose(); });
    return () => { window.dispatchEvent(new Event(PAYMENT_CLOSED)); };
    // Only when the window opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** After a payment window is closed: back to the split, or done when nothing was paid. */
  const paymentClosed = async () => {
    let latest: CardCart | null = null;
    try { latest = await eftposService.getCart(saleUid); } catch { /* the notice bar keeps showing it */ }
    const partPaid = !!latest?.parts.length && latest.remaining_cents > 0 && latest.latest?.status === 'approved';
    if (partPaid || (start && latest && !latest.latest)) { setCart(latest); setAmount(null); setActiveId(null); setOriginal(null); setConfirmRefund(null); }
    else onClose();
  };

  if (activeId) {
    return (
      <CardPaymentDialog
        key={activeId}
        paymentId={activeId}
        onSaved={({ sale }) => { if (sale) onSaved(sale); }}
        onPartPaid={({ transaction }) => {
          if (transaction.approved_cents !== null && transaction.approved_cents < transaction.amount_cents) {
            toast(`The bank approved only ${fromCents(transaction.approved_cents)} of ${fromCents(transaction.amount_cents)}. The rest is still to pay.`, { duration: 10_000 });
          }
          void refresh();
        }}
        onClose={() => void paymentClosed()}
      />
    );
  }

  if (!cart) return null;

  const parts = cart.parts;
  const isReturn = parts[0]?.txn_type === 'R';
  const total = parts.length ? cart.total_cents : start?.totalCents ?? 0;
  const remaining = parts.length ? cart.remaining_cents : total;
  // Suggest the same share for the next person
  const suggested = shareCents ? Math.min(shareCents, remaining) : remaining;
  const text = amount ?? fromCents(suggested);
  const cents = /^\d+([.,]\d{1,2})?$/.test(text.trim()) ? toCents(Number(text.trim().replace(',', '.'))) : 0;
  const valid = cents > 0 && cents <= remaining;
  const refundCents = original ? Math.min(remaining, original.refundable_cents) : 0;

  const act = async (action: () => Promise<void>, fallback: string) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      toast.error(errorMessage(error, fallback));
      // The answer may have been lost after it worked
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const payByCard = () => act(async () => {
    if (!shareCents) setShareCents(cents);
    const payment = await eftposService.startPurchase(saleUid, cents, total, parts.length ? undefined : start?.sale);
    setActiveId(payment.eftpos_txn_id);
  }, 'The card payment could not be started');

  const refundNext = () => act(async () => {
    const payment = await eftposService.startRefund(original!.eftpos_txn_id, saleUid, refundCents, total);
    setActiveId(payment.eftpos_txn_id);
  }, 'The card refund could not be started');

  const finish = (method: RestMethod) => act(async () => {
    onSaved(await eftposService.finishCart(saleUid, method, remaining));
  }, 'The sale could not be saved');

  const giveBack = (id: string, partCents: number) => act(async () => {
    const refund = await eftposService.startRefund(id, newId(), partCents);
    setActiveId(refund.eftpos_txn_id);
  }, 'The refund could not be started');

  return (
    <Modal isOpen onClose={() => { if (!busy) onClose(); }} title={isReturn ? 'Refund to more than one card' : 'Split payment'} size="md">
      <div className="space-y-4" data-testid="split-payment">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-500">{isReturn ? 'Left to refund' : 'Left to pay'}</p>
            <p className="text-3xl font-bold tabular-nums text-gray-900">{fromCents(remaining)}</p>
          </div>
          <p className="text-sm tabular-nums text-gray-500">of {fromCents(total)}</p>
        </div>

        {!!parts.length && cartTotalCents !== undefined && cartTotalCents !== total && (
          <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            The cart changed after the first card. This finishes the sale as it was then, for {fromCents(total)}.
          </p>
        )}

        {parts.map((part, i) => (
          <div key={part.eftpos_txn_id} className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            <span className="flex items-center gap-2">
              <CheckCircleIcon className="h-5 w-5" /> Card {i + 1}: {fromCents(part.part_cents)} {isReturn ? 'refunded' : 'approved'}
            </span>
            {!isReturn && isManager && part.rfn && (confirmRefund === part.eftpos_txn_id ? (
              <span className="flex gap-2">
                <Button size="xs" variant="danger" disabled={busy} onClick={() => giveBack(part.eftpos_txn_id, part.part_cents)}>
                  Refund {fromCents(part.part_cents)}
                </Button>
                <Button size="xs" variant="ghost" onClick={() => setConfirmRefund(null)}>Keep</Button>
              </span>
            ) : (
              <button className="text-xs font-semibold underline underline-offset-2" onClick={() => setConfirmRefund(part.eftpos_txn_id)}>
                Give back
              </button>
            ))}
          </div>
        ))}

        {isReturn ? (
          <>
            <RefundPicker amountCents={remaining} selected={original} onSelect={setOriginal} />
            <Button className="w-full" isLoading={busy} disabled={!original} leftIcon={<CreditCardIcon className="h-5 w-5" />} onClick={refundNext}>
              {original ? `Refund ${fromCents(refundCents)} to card` : 'Refund to card'}
            </Button>
            <Button className="w-full" variant="outline" disabled={busy} leftIcon={<BanknotesIcon className="h-5 w-5" />} onClick={() => finish('cash')}>
              Give the last {fromCents(remaining)} in cash
            </Button>
          </>
        ) : (
          <>
            {!parts.length && (
              <div className="flex gap-2">
                {SHARES.map((n) => (
                  <Button
                    key={n}
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={() => { const share = Math.ceil(total / n); setShareCents(share); setAmount(fromCents(share)); }}
                  >
                    Split by {n}
                  </Button>
                ))}
              </div>
            )}
            <label className="block text-xs font-semibold text-gray-700">
              Amount for this card
              <input
                value={text}
                onChange={(e) => { setAmount(e.target.value); setShareCents(null); }}
                onFocus={(e) => e.target.select()}
                onKeyDown={(e) => { if (e.key === 'Enter' && valid && !busy) { e.preventDefault(); void payByCard(); } }}
                inputMode="decimal"
                autoFocus
                className="mt-1.5 w-full rounded-lg border border-gray-200 px-3 py-2.5 text-lg font-semibold tabular-nums"
              />
            </label>
            {text.trim() !== '' && !valid && (
              <p role="alert" className="text-xs text-red-700">Enter an amount from 0.01 to {fromCents(remaining)}</p>
            )}
            <Button className="w-full" isLoading={busy} disabled={!valid} leftIcon={<CreditCardIcon className="h-5 w-5" />} onClick={payByCard}>
              {valid ? `Pay ${fromCents(cents)} by card` : 'Pay by card'}
            </Button>
            {parts.length ? restMethods.map((method) => (
              <Button
                key={method}
                className="w-full"
                variant="outline"
                disabled={busy}
                leftIcon={method === 'cash' ? <BanknotesIcon className="h-5 w-5" /> : <TicketIcon className="h-5 w-5" />}
                onClick={() => finish(method)}
              >
                {method === 'cash' ? `Received ${fromCents(remaining)} in cash` : `Received ${fromCents(remaining)} by voucher`}
              </Button>
            )) : restMethods.length > 0 && (
              <p className="text-sm text-gray-600">Take the card payments first. The last part can also be {restMethods.join(' or ')}.</p>
            )}
            {!!parts.length && !isManager && (
              <p className="text-xs text-gray-500">To cancel this sale, ask a manager to give the card payments back.</p>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
