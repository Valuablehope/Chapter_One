import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  CheckCircleIcon,
  CreditCardIcon,
  ExclamationTriangleIcon,
  PrinterIcon,
  XCircleIcon,
} from '@heroicons/react/24/outline';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import {
  eftposService,
  EftposPayment,
  EftposReceipt,
  errorMessage,
  fromCents,
  newId,
  TerminalKey,
} from '../../services/eftposService';
import { printCardReceipt } from '../../utils/printCardReceipt';
import { useAuthStore } from '../../store/authStore';

interface Props {
  paymentId: string;
  /** The card is approved and the sale is saved */
  onSaved: (payment: EftposPayment) => void;
  /** The card is approved, but more has to be paid before the sale can be saved */
  onPartPaid: (payment: EftposPayment) => void;
  onClose: () => void;
}

const KEY_LABELS: Record<TerminalKey, string> = { cancel: 'Cancel', yes: 'Yes', no: 'No', auth: 'Send' };

/**
 * Follows one card payment to its end. The backend runs the payment and saves
 * the sale, so closing or reloading this window never loses either.
 */
export default function CardPaymentDialog({ paymentId, onSaved, onPartPaid, onClose }: Props) {
  const role = useAuthStore((s) => s.user?.role);
  const isManager = role === 'manager' || role === 'admin';
  const [id, setId] = useState(paymentId);
  const [payment, setPayment] = useState<EftposPayment | null>(null);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [entry, setEntry] = useState('');
  const [note, setNote] = useState('');
  const [printFailed, setPrintFailed] = useState(false);
  const finished = useRef(false);
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;
  const onPartPaidRef = useRef(onPartPaid);
  onPartPaidRef.current = onPartPaid;

  const print = useCallback(async (receipts: EftposReceipt[]) => {
    let ok = true;
    for (const receipt of receipts) ok = (await printCardReceipt(receipt.receipt_text)) && ok;
    setPrintFailed(!ok);
  }, []);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      let delay = 700;
      try {
        const latest = await eftposService.getPayment(id);
        if (stopped) return;
        setOffline(false);
        setPayment(latest);

        const fresh: EftposReceipt[] = [];
        for (const receipt of latest.receipts) {
          if (!receipt.printed_at && (await eftposService.claimReceiptPrint(id, receipt.receipt_id))) fresh.push(receipt);
        }
        if (fresh.length) await print(fresh);

        const { status } = latest.transaction;
        if (latest.sale && !finished.current) {
          finished.current = true;
          onSavedRef.current(latest);
          return;
        }
        if (latest.part_paid && !latest.transaction.sale_error && !finished.current) {
          finished.current = true;
          onPartPaidRef.current(latest);
          return;
        }
        if (['declined', 'timed_out', 'not_sent'].includes(status)) return;
        if (status === 'approved') delay = 1500;
        if (status === 'unknown') delay = 3000;
      } catch {
        if (stopped) return;
        setOffline(true);
        delay = 2000;
      }
      if (!stopped) timer = setTimeout(poll, delay);
    };
    void poll();
    return () => { stopped = true; clearTimeout(timer); };
  }, [id, print]);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
      setPayment(await eftposService.getPayment(id));
    } catch (error) {
      toast.error(errorMessage(error, 'That did not work. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const txn = payment?.transaction;
  const status = txn?.status;
  const isRefund = txn?.txn_type === 'R';
  const inProgress = !txn || status === 'created' || status === 'sent';
  const notPaid = status === 'declined' || status === 'timed_out' || status === 'not_sent';
  const refundWithoutSale = isRefund && status === 'approved' && !txn?.sale_id && !txn?.sale_error;
  const display = payment?.display;

  // While the terminal is working, closing would only hide it
  const close = () => { if (!inProgress || (offline && !payment?.running)) onClose(); };

  return (
    <Modal isOpen onClose={close} title={isRefund ? 'Card refund' : 'Card payment'} size="md" showCloseButton={!inProgress}>
      <div className="space-y-4" data-testid="card-payment">
        {txn && (
          <p className="text-center text-3xl font-bold tabular-nums text-gray-900">
            {txn.currency_code} {fromCents(txn.amount_cents)}
          </p>
        )}

        {offline && (
          <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Can’t reach the POS service. Don’t charge the customer again. Trying again…
          </p>
        )}

        {inProgress && (
          <>
            <div className="min-h-[88px] rounded-xl bg-gray-900 px-4 py-5 text-center font-mono text-lg text-white" aria-live="polite">
              {display?.lines.some((l) => l.trim())
                ? display.lines.map((line, i) => <div key={i}>{line}</div>)
                : <span className="inline-flex items-center gap-2"><CreditCardIcon className="h-5 w-5" /> Follow the card terminal</span>}
            </div>
            {display?.keys.includes('auth') && (
              <input
                value={entry}
                onChange={(e) => setEntry(e.target.value)}
                maxLength={60}
                autoFocus
                aria-label="Value asked for by the terminal"
                className="w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm"
              />
            )}
            <div className="flex justify-center gap-3">
              {display?.keys.map((key) => (
                <Button
                  key={key}
                  variant={key === 'yes' || key === 'auth' ? 'primary' : 'outline'}
                  disabled={busy}
                  onClick={() => run(async () => { await eftposService.pressKey(id, key, key === 'auth' ? entry : undefined); setEntry(''); })}
                >
                  {key === 'cancel' && display.cancelIsOk ? 'OK' : KEY_LABELS[key]}
                </Button>
              ))}
            </div>
          </>
        )}

        {status === 'approved' && (
          <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-800">
            <CheckCircleIcon className="h-6 w-6 flex-shrink-0" />
            <div>
              <p className="font-bold">Approved</p>
              {!refundWithoutSale && !txn?.sale_error && <p className="text-sm">Saving the sale…</p>}
            </div>
          </div>
        )}

        {status === 'approved' && txn?.sale_error && (
          <div role="alert" className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <p className="font-bold">The card was {isRefund ? 'refunded' : 'charged'}, but the sale isn’t saved. Don’t charge again.</p>
            <p>{txn.sale_error}</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" isLoading={busy} onClick={() => run(() => eftposService.saveSale(id))}>Try saving again</Button>
              {!isRefund && isManager && txn.rfn && (
                <Button
                  size="sm"
                  variant="danger"
                  disabled={busy}
                  onClick={() => run(async () => {
                    const refund = await eftposService.startRefund(id, newId(), txn.approved_cents ?? txn.amount_cents);
                    setPayment(null);
                    setId(refund.eftpos_txn_id);
                  })}
                >
                  Refund the card
                </Button>
              )}
            </div>
          </div>
        )}

        {notPaid && (
          <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">
            <XCircleIcon className="h-6 w-6 flex-shrink-0" />
            <div>
              <p className="font-bold">
                {status === 'declined' ? 'Declined' : status === 'timed_out' ? 'Timed out' : 'Not sent to the card terminal'}
              </p>
              {txn?.response_text && <p className="text-sm">{txn.response_text}</p>}
              <p className="mt-1 text-sm">
                {isRefund ? 'Nothing was refunded.' : 'The customer was not charged. You can try again or use another payment method.'}
              </p>
            </div>
          </div>
        )}

        {status === 'unknown' && (
          <div role="alert" className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            <div className="flex items-start gap-3">
              <ExclamationTriangleIcon className="h-6 w-6 flex-shrink-0" />
              <div>
                <p className="font-bold">Result not confirmed. Don’t charge again.</p>
                <p>The link to the terminal was lost, so the card may have been charged. The POS keeps checking.</p>
              </div>
            </div>
            <Button size="sm" isLoading={busy} onClick={() => run(eftposService.recover)}>Check now</Button>
            {isManager ? (
              <details>
                <summary className="cursor-pointer font-semibold">The terminal can’t confirm it</summary>
                <div className="mt-2 space-y-2">
                  <label className="block">
                    Check the terminal’s own history or the bank first. How was it confirmed?
                    <input
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-2"
                    />
                  </label>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" disabled={busy || note.trim().length < 5}
                      onClick={() => run(() => eftposService.resolve(id, 'approved', note.trim()))}>It was approved</Button>
                    <Button size="sm" variant="outline" disabled={busy || note.trim().length < 5}
                      onClick={() => run(() => eftposService.resolve(id, 'declined', note.trim()))}>It was not approved</Button>
                  </div>
                </div>
              </details>
            ) : <p>If it stays like this, ask a manager.</p>}
          </div>
        )}

        {printFailed && <p role="alert" className="text-sm font-semibold text-red-700">The card receipt didn’t print. Check the printer, then print it again.</p>}

        <div className="flex justify-end gap-3">
          {!!payment?.receipts.length && (
            <Button variant="ghost" size="sm" leftIcon={<PrinterIcon className="h-4 w-4" />} onClick={() => void print(payment.receipts)}>
              Print card receipt again
            </Button>
          )}
          {!inProgress && <Button variant="outline" size="sm" onClick={close}>Close</Button>}
        </div>
      </div>
    </Modal>
  );
}
