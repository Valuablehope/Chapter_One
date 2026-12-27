import type { StoreSettings } from '../services/storeService';

type StoreMoney = Pick<StoreSettings, 'currency_code'> | null | undefined;

/** Australian and New Zealand shops write $12.00 and 27 Dec 2026, not A$12.00 and Dec 27, 2026. */
export function storeLocale(currency?: string | null, language = 'en'): string {
  if (language === 'ar') return 'ar-EG';
  if (currency === 'AUD') return 'en-AU';
  if (currency === 'NZD') return 'en-NZ';
  return 'en-US';
}

export function formatMoney(amount: number, currency?: string | null, language = 'en'): string {
  const code = currency || 'USD';
  try {
    return new Intl.NumberFormat(storeLocale(code, language), {
      style: 'currency',
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(amount));
  } catch {
    return `${code} ${Number(amount).toFixed(2)}`;
  }
}

/** Shops in these countries charge GST, and their receipts say so. */
export const usesGst = (settings: StoreMoney): boolean =>
  settings?.currency_code === 'AUD' || settings?.currency_code === 'NZD';

/**
 * An Australian receipt may only be called a tax invoice when it shows the
 * shop's ABN. Shops enter it in the receipt header, footer or address.
 */
export function isTaxInvoice(settings: StoreSettings | null | undefined, taxTotal: number): boolean {
  if (settings?.currency_code !== 'AUD' || taxTotal <= 0) return false;
  // The custom header replaces the name and address
  const top = settings.receipt_header?.trim() ? settings.receipt_header : settings.address;
  return /\bA\.?B\.?N\b\D{0,5}\d/i.test(`${top ?? ''}\n${settings.receipt_footer ?? ''}`);
}
