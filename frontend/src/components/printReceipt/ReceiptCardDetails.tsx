import type { SaleCardDetails } from '../../services/saleService';
import { useTranslation } from '../../i18n/I18nContext';

/** Card terminal payments of a sale, with the bank's reference. Never card numbers. */
export function ReceiptCardDetails({
  cards,
  formatCurrency,
}: {
  cards?: SaleCardDetails[] | null;
  formatCurrency: (n: number) => string;
}) {
  const { t } = useTranslation();
  if (!cards?.length) return null;

  return (
    <div className="text-[11px] border-t border-dashed border-black pt-1.5 mt-1.5 text-black" data-testid="receipt-cards">
      {cards.map((card) => (
        <div key={card.reference} className="leading-[1.5] mb-1">
          <div className="flex justify-between gap-2 font-semibold">
            <span>{[t(card.txn_type === 'R' ? 'receipt.card_refund' : 'receipt.card_purchase'), card.card_type].filter(Boolean).join(' · ')}</span>
            <span className="font-mono">{formatCurrency((card.txn_type === 'R' ? -1 : 1) * card.amount_cents / 100)}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>{t('receipt.card_reference', { reference: card.reference })}</span>
            {card.auth_code && <span>{t('receipt.card_auth', { code: card.auth_code })}</span>}
          </div>
        </div>
      ))}
    </div>
  );
}
