import { StoreSettings } from '../services/storeService';
import { Customer } from '../services/customerService';
import { CartItem } from '../services/saleService';
import { useTranslation } from '../i18n/I18nContext';
import { formatMoney, storeLocale, usesGst } from '../utils/money';
import { shopTimeZone } from '../utils/timezone';
import {
  MinimalReceiptHeader,
  MinimalReceiptMeta,
  MinimalReceiptLineTable,
  MinimalReceiptTotals,
  type TotalRow,
  MinimalReceiptFooter,
  MinimalReceiptPayments,
  ModernReceiptHeader,
  ModernReceiptMeta,
  ModernReceiptLineTable,
  ModernReceiptTotals,
  ModernReceiptFooter,
  ModernReceiptPayments,
  ModernReceiptQr,
  ReceiptCardDetails,
  ReceiptTaxInvoiceTitle,
  formatLbpGrand,
  formatLbpPlain,
} from './printReceipt';

interface ReceiptProps {
  settings: StoreSettings | null;
  sale: any;
  customer: Customer | null;
  items: CartItem[];
}

export default function Receipt({ settings, sale, customer, items }: ReceiptProps) {
  const { t } = useTranslation();

  const formatCurrency = (amount: number) => formatMoney(amount, settings?.currency_code);

  const formatDate = (dateString: string) => {
    const timezone = shopTimeZone(settings?.timezone);
    try {
      return new Intl.DateTimeFormat(storeLocale(settings?.currency_code), {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: timezone,
      }).format(new Date(dateString));
    } catch {
      return new Date(dateString).toLocaleString();
    }
  };

  if (!sale) return null;

  const deliveryCharge = Number(sale.delivery_charge || 0);
  const inDrawer = settings?.include_delivery_in_drawer !== false;
  const drawerTotal = Number(sale.grand_total || 0);
  const subtotal = Number(sale.subtotal || 0);
  const taxTotal = Number(sale.tax_total || 0);
  const discountTotal = Number(sale.discount_total || 0);
  const serviceFeeAmount = Number(sale.restaurant_service_fee_amount || 0);
  const serviceFeeRate = Number(sale.restaurant_service_fee_rate || 0);
  const isRestaurantSale = sale.restaurant_table_number != null || sale.restaurant_order_type != null || serviceFeeAmount > 0;

  // Robust heuristic: Check if this specific sale was saved with delivery already in its grand_total.
  // We compare the saved grand_total (drawerTotal) against the calculated merchandise total
  // with and without delivery to see which one it matches more closely.
  const merchTotal = subtotal + (settings?.tax_inclusive ? 0 : taxTotal) - discountTotal;
  const wasSavedWithDelivery = deliveryCharge > 0 &&
    Math.abs(drawerTotal - (merchTotal + deliveryCharge)) < Math.abs(drawerTotal - merchTotal);

  // Same heuristic for the restaurant service fee: older restaurant sales stored the fee
  // only in restaurant_sale_context, so their grand_total excludes it.
  const baseTotal = wasSavedWithDelivery ? merchTotal + deliveryCharge : merchTotal;
  const wasSavedWithServiceFee = serviceFeeAmount !== 0 &&
    Math.abs(drawerTotal - (baseTotal + serviceFeeAmount)) < Math.abs(drawerTotal - baseTotal);

  const invoiceTotal = (wasSavedWithDelivery ? drawerTotal : (drawerTotal + deliveryCharge)) +
    (serviceFeeAmount !== 0 && !wasSavedWithServiceFee ? serviceFeeAmount : 0);

  // Prefer the exact LBP total snapshotted at checkout over re-deriving it from
  // invoiceTotal (which would drift if the exchange rate has changed since, or if
  // any line's LBP price differs from a straight rate conversion of its USD price).
  const lbp = settings?.show_lbp_price === false
    ? null
    : sale.grand_total_lbp != null
      ? Number(sale.grand_total_lbp)
      : formatLbpGrand(invoiceTotal, settings?.lbp_exchange_rate, settings?.round_lbp_to_1000);

  // When only some items have GST (fresh food often has none), the receipt marks the ones that do
  const withGst = (item: CartItem) => usesGst(settings) && !!settings?.tax_inclusive && Number(item.tax_rate) > 0;
  const someWithoutGst = items.some(withGst) && !items.every(withGst);

  const lineRows = items.map((item) => {
    const isReturn = !!(item as any).is_return;
    const absTotal = Math.abs(Number(item.line_total));
    return {
      description: `${item.product?.name || (item as any).product_name || '—'}${someWithoutGst && withGst(item) ? ' *' : ''}`,
      qty: isReturn ? `-${Number(item.qty)}` : Number(item.qty).toString(),
      price: formatCurrency(Number(item.unit_price)),
      total: isReturn ? `-${formatCurrency(absTotal)}` : formatCurrency(absTotal),
      isReturn,
    };
  });

  const totalRows: TotalRow[] = [];

  if (settings?.tax_inclusive) {
    const merchandise = Number(sale.subtotal) + Number(sale.tax_total);
    totalRows.push({
      label: t('receipt.subtotal'),
      value: formatCurrency(merchandise),
    });
  } else {
    totalRows.push({
      label: t('receipt.subtotal'),
      value: formatCurrency(Number(sale.subtotal)),
    });
    if (Number(sale.tax_total) > 0) {
      totalRows.push({
        label: t(usesGst(settings) ? 'receipt.gst' : 'receipt.tax'),
        value: formatCurrency(Number(sale.tax_total)),
      });
    }
  }

  if (serviceFeeAmount !== 0) {
    totalRows.push({
      label: t('receipt.service_fee', { rate: serviceFeeRate }),
      value: formatCurrency(serviceFeeAmount),
    });
  }

  if (Number(sale.discount_total) > 0) {
    const discLabel =
      sale.discount_rate != null && Number(sale.discount_rate) > 0
        ? `${t('receipt.discount')} (${sale.discount_rate}%)`
        : t('receipt.discount');
    totalRows.push({
      label: discLabel,
      value: `-${formatCurrency(Number(sale.discount_total))}`,
    });
  }

  if (deliveryCharge > 0) {
    totalRows.push({
      label: inDrawer ? t('receipt.delivery') : `${t('receipt.delivery')} (${t('receipt.not_in_drawer')})`,
      value: formatCurrency(deliveryCharge),
    });
  }

  totalRows.push({
    label: t('receipt.net_total'),
    value: formatCurrency(invoiceTotal),
    emphasis: 'strong',
  });

  // Prices include GST, so the total has to say how much of it is GST.
  // A discount lowers the GST by the same share.
  const gstIncluded = usesGst(settings) && settings?.tax_inclusive
    ? Math.round(taxTotal * (1 - Number(sale.discount_rate || 0) / 100) * 100) / 100
    : 0;
  if (gstIncluded !== 0) {
    totalRows.push({ label: t(serviceFeeAmount !== 0 || deliveryCharge > 0 ? 'receipt.gst_items' : someWithoutGst ? 'receipt.gst_included_marked' : 'receipt.gst_included'), value: formatCurrency(gstIncluded) });
  }

  if (lbp != null) {
    totalRows.push({
      label: t('receipt.net_total_lbp'),
      value: `${formatLbpPlain(lbp)} LBP`,
      emphasis: 'strongSub',
    });
  }

  const metaRows = [
    { label: t('receipt.receipt_no'), value: String(sale.receipt_no) },
    { label: t('receipt.date'), value: formatDate(sale.created_at) },
  ];

  if (customer?.full_name?.trim()) {
    metaRows.push({
      label: t('receipt.customer'),
      value: customer.full_name.trim(),
    });
  }

  if (sale.restaurant_order_type === 'takeaway' || sale.restaurant_order_type === 'delivery') {
    metaRows.push({
      label: t('receipt.order_type'),
      value: t(sale.restaurant_order_type === 'delivery' ? 'restaurant_pos.delivery' : 'restaurant_pos.walk_in'),
    });
    if (sale.restaurant_customer_name) {
      metaRows.push({ label: t('receipt.customer'), value: String(sale.restaurant_customer_name) });
    }
    if (sale.restaurant_customer_phone) {
      metaRows.push({ label: t('receipt.phone'), value: String(sale.restaurant_customer_phone) });
    }
    if (sale.restaurant_order_type === 'delivery' && sale.restaurant_delivery_address) {
      metaRows.push({ label: t('receipt.address'), value: String(sale.restaurant_delivery_address) });
    }
  } else if (sale.restaurant_table_number != null) {
    metaRows.push({
      label: t('receipt.table'),
      value: String(sale.restaurant_table_number),
    });
    if (settings?.restaurant_track_guests_per_table && sale.restaurant_guest_count != null) {
      metaRows.push({
        label: t('receipt.guests'),
        value: String(sale.restaurant_guest_count),
      });
    }
  }

  const rawPayments: { method: string; amount: number | string }[] = Array.isArray(sale.payments) ? sale.payments : [];
  const payments = [...rawPayments.map(p => ({ ...p, amount: Number(p.amount) }))];

  // If delivery was not in the drawer, virtually add it to the cash payment 
  // on the receipt so the customer sees they paid the full Net Total.
  if (!wasSavedWithDelivery && deliveryCharge > 0) {
    const cashIdx = payments.findIndex(p => p.method?.toLowerCase() === 'cash');
    if (cashIdx !== -1) {
      payments[cashIdx].amount += deliveryCharge;
    } else {
      payments.push({ method: 'cash', amount: deliveryCharge });
    }
  }

  const isModern = settings?.receipt_template === 'modern';

  return (
    <div className="bg-white print:shadow-none">
      <div className="receipt-container receipt-print-root max-w-[80mm] mx-auto print:p-2 p-4 bg-white text-black">
        {isModern ? (
          <>
            <ModernReceiptHeader settings={settings} />
            <ReceiptTaxInvoiceTitle settings={settings} gst={gstIncluded} extraCharges={serviceFeeAmount + deliveryCharge} />
            <ModernReceiptMeta rows={metaRows} />
            <ModernReceiptLineTable rows={lineRows} />
            <ModernReceiptTotals rows={totalRows} itemCount={lineRows.length} />
            {payments.length > 0 && (
              <ModernReceiptPayments
                payments={payments}
                grandTotal={invoiceTotal}
                formatCurrency={formatCurrency}
              />
            )}
            <ReceiptCardDetails cards={sale.card_payments} formatCurrency={formatCurrency} />
            <ModernReceiptQr imageUrl={settings?.receipt_qr_payment_link} />
            <ModernReceiptFooter settings={settings} variant={isRestaurantSale ? 'restaurant' : 'sale'} />
          </>
        ) : (
          <>
            <MinimalReceiptHeader settings={settings} />
            <ReceiptTaxInvoiceTitle settings={settings} gst={gstIncluded} extraCharges={serviceFeeAmount + deliveryCharge} />
            <MinimalReceiptMeta rows={metaRows} />
            <MinimalReceiptLineTable rows={lineRows} />
            <MinimalReceiptTotals rows={totalRows} />
            {payments.length > 0 && (
              <MinimalReceiptPayments
                payments={payments}
                grandTotal={invoiceTotal}
                formatCurrency={formatCurrency}
              />
            )}
            <ReceiptCardDetails cards={sale.card_payments} formatCurrency={formatCurrency} />
            <MinimalReceiptFooter settings={settings} variant={isRestaurantSale ? 'restaurant' : 'sale'} />
          </>
        )}
      </div>
    </div>
  );
}
