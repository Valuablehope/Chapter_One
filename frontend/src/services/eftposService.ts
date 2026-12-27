import { useEffect, useState } from 'react';
import api from './api';
import type { CreateSaleData, Sale } from './saleService';

export type EftposStatus = 'created' | 'sent' | 'approved' | 'declined' | 'timed_out' | 'not_sent' | 'unknown';
export type TerminalKey = 'cancel' | 'yes' | 'no' | 'auth';

export interface EftposConfig {
  eftpos_enabled: boolean;
  eftpos_host: string;
  eftpos_port: number;
  eftpos_receipt_mode: string;
  eftpos_tipping: boolean;
}

export interface EftposTransaction {
  eftpos_txn_id: string;
  txn_ref: string;
  txn_type: 'P' | 'R';
  status: EftposStatus;
  amount_cents: number;
  approved_cents: number | null;
  currency_code: string;
  tip_cents: number | null;
  surcharge_cents: number | null;
  sale_uid: string;
  sale_id: string | null;
  sale_error: string | null;
  response_code: string | null;
  response_text: string | null;
  rfn: string | null;
  host_ref: string | null;
  recovered: boolean;
  created_at: string;
}

/** Card payments of a sale that is not saved yet */
export interface CardCart {
  parts: (EftposTransaction & { part_cents: number })[];
  total_cents: number;
  paid_cents: number;
  remaining_cents: number;
  /** The newest payment that is approved or still unconfirmed */
  latest: EftposTransaction | null;
}

export interface PartPaidSale {
  sale_uid: string;
  txn_type: 'P' | 'R';
  currency_code: string;
  total_cents: number;
  paid_cents: number;
}

/** How the last part of a split payment can be paid without a card */
export type RestMethod = 'cash' | 'voucher';

export interface SaleCardPayment extends EftposTransaction {
  receipt_no: string;
  refundable_cents: number;
}

export interface ReturnedItem {
  product_id: string;
  unit_price: number;
  qty: number;
}

export interface EftposReceipt {
  receipt_id: string;
  receipt_type: string;
  receipt_text: string;
  printed_at: string | null;
}

export interface TerminalDisplay {
  lines: string[];
  keys: TerminalKey[];
  cancelIsOk: boolean;
}

export interface EftposPayment {
  transaction: EftposTransaction;
  receipts: EftposReceipt[];
  /** The saved sale, once there is one */
  sale: Sale | null;
  /** Approved, but it covers only a part of the sale */
  part_paid: boolean;
  running: boolean;
  display: TerminalDisplay | null;
}

export interface EftposAttention {
  unfinished: EftposTransaction | null;
  approved_without_sale: EftposTransaction[];
  recovered: EftposTransaction[];
  part_paid: PartPaidSale[];
}

/** The backend adds the payment line itself, from the amount the bank approved. */
export type CardSaleData = Omit<CreateSaleData, 'payments' | 'client_sale_id'>;

const CONFIG_CHANGED = 'eftpos-config-changed';
/** Sent when a payment window closes, so the notice bar is up to date at once */
export const PAYMENT_CLOSED = 'eftpos-payment-closed';

export const newId = () => crypto.randomUUID();
export const toCents = (amount: number) => Math.round(amount * 100);
export const fromCents = (cents: number) => (cents / 100).toFixed(2);

export const errorMessage = (error: any, fallback: string): string =>
  error?.response?.data?.error?.message || error?.message || fallback;

async function get<T>(path: string, params?: object): Promise<T> {
  return (await api.get<{ data: T }>(`/eftpos${path}`, { params })).data.data;
}
async function post<T>(path: string, body: object = {}, timeout?: number): Promise<T> {
  return (await api.post<{ data: T }>(`/eftpos${path}`, body, timeout ? { timeout } : undefined)).data.data;
}

export const eftposService = {
  getConfig: () => get<EftposConfig>('/config'),

  async updateConfig(config: EftposConfig): Promise<EftposConfig> {
    const response = await api.put<{ data: EftposConfig }>('/eftpos/config', {
      enabled: config.eftpos_enabled,
      host: config.eftpos_host,
      port: config.eftpos_port,
      receipt_mode: config.eftpos_receipt_mode,
      tipping: config.eftpos_tipping,
    });
    window.dispatchEvent(new Event(CONFIG_CHANGED));
    return response.data.data;
  },

  testTerminal: () => post<{ success: boolean; responseText: string; loggedOn: boolean }>('/test', {}, 45_000),

  /** `sale` is needed for the first card only */
  startPurchase: (saleUid: string, amountCents: number, totalCents: number, sale?: CardSaleData) =>
    post<EftposTransaction>('/purchases', {
      client_request_id: newId(), sale_uid: saleUid, amount_cents: amountCents, sale_total_cents: totalCents, sale,
    }),

  startRefund: (originalTxnId: string, saleUid: string, amountCents: number, totalCents = amountCents, sale?: CardSaleData) =>
    post<EftposTransaction>('/refunds', {
      client_request_id: newId(), original_txn_id: originalTxnId, sale_uid: saleUid,
      amount_cents: amountCents, sale_total_cents: totalCents, sale,
    }),

  getPayment: (id: string) => get<EftposPayment>(`/payments/${id}`),
  pressKey: (id: string, key: TerminalKey, data?: string) => post<void>(`/payments/${id}/key`, { key, data }),
  saveSale: (id: string) => post<EftposPayment>(`/payments/${id}/save-sale`),
  /** Can wait for two terminal lookups */
  recover: () => post<EftposTransaction | null>('/recover', {}, 400_000),
  resolve: (id: string, outcome: 'approved' | 'declined', note: string) =>
    post<EftposTransaction>(`/payments/${id}/resolve`, { outcome, note }),
  getAttention: () => get<EftposAttention>('/attention'),
  getCart: (saleUid: string) => get<CardCart>(`/for-cart/${saleUid}`),
  finishCart: (saleUid: string, method: RestMethod, amountCents: number) =>
    post<Sale>(`/for-cart/${saleUid}/finish`, { method, amount_cents: amountCents }),
  findForSale: (by: { sale_id: string } | { receipt_no: string }) => get<SaleCardPayment[]>('/for-sale', by),
  /** What earlier card refunds of this sale already gave back */
  getReturned: (saleId: string) => get<ReturnedItem[]>(`/returned/${saleId}`),
  claimReceiptPrint: async (id: string, receiptId: string) =>
    (await post<{ print: boolean }>(`/payments/${id}/receipts/${receiptId}/print`)).print,
};

/** Whether this till takes card payments through Linkly. False until known, and on any error. */
export function useEftposEnabled(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let current = true;
    const load = () => {
      eftposService.getConfig()
        .then((config) => { if (current) setEnabled(config.eftpos_enabled); })
        .catch(() => { if (current) setEnabled(false); });
    };
    load();
    window.addEventListener(CONFIG_CHANGED, load);
    return () => { current = false; window.removeEventListener(CONFIG_CHANGED, load); };
  }, []);
  return enabled;
}
