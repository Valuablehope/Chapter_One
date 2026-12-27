import type { StoreSettings } from '../../services/storeService';
import { useTranslation } from '../../i18n/I18nContext';
import { isTaxInvoice } from '../../utils/money';

/** The heading an Australian receipt needs to count as a tax invoice. */
export function ReceiptTaxInvoiceTitle({
  settings,
  gst,
  extraCharges,
}: {
  settings: StoreSettings | null;
  gst: number;
  /** Service fee and delivery. The POS doesn't work out GST on these, so the GST shown would be too low. */
  extraCharges: number;
}) {
  const { t } = useTranslation();
  if (extraCharges > 0 || !isTaxInvoice(settings, gst)) return null;
  return <div className="text-center font-bold text-[14px] text-black mb-2">{t('receipt.tax_invoice')}</div>;
}
