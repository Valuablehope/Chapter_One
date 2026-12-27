import { BaseModel, PaginatedResult } from './BaseModel';
import type { PosModuleType } from './StoreSettingsModel';
import { repairHtmlEntityOverEncoding } from '../utils/sanitize';

export interface Store {
  store_id: string;
  code: string;
  name: string;
  address?: string;
  phone?: string | null;
  is_active: boolean;
  created_at: string;
  timezone?: string; // From stores table
  // Store Settings Fields (from store_settings table)
  currency_code?: string;
  tax_inclusive?: boolean;
  theme?: string;
  tax_rate?: number | null;
  receipt_footer?: string | null;
  auto_backup?: boolean;
  backup_frequency?: string;
  low_stock_threshold?: number;
  show_stock?: boolean;
  auto_add_qty?: boolean;
  allow_negative?: boolean;
  paper_size?: string;
  auto_print?: boolean;
  receipt_header?: string;
  pos_module_type?: PosModuleType;
  restaurant_table_count?: number | null;
  restaurant_track_guests_per_table?: boolean;
  lbp_exchange_rate?: number | null;
  label_show_lbp?: boolean;
  label_store_name_size?: number | null;
  label_product_name_size?: number | null;
  label_lbp_size?: number | null;
  label_price_size?: number | null;
  label_header_align?: string | null;
  label_header_font_weight?: number | null;
  label_title_align?: string | null;
  label_title_font_weight?: number | null;
  label_lbp_row_align?: string | null;
  label_lbp_prefix_size?: number | null;
  label_lbp_prefix_weight?: number | null;
  label_lbp_amount_weight?: number | null;
  label_price_row_align?: string | null;
  label_currency_size?: number | null;
  label_currency_weight?: number | null;
  label_price_amount_weight?: number | null;
  label_section_order?: unknown;
  show_lbp_price?: boolean;
  round_lbp_to_1000?: boolean;
  lbp_primary_price?: boolean;
  ui_resolution?: string;
  heading_size?: string;
  body_size?: string;
  label_height_mm?: number | null;
  label_canvas_elements?: unknown;
  include_delivery_in_drawer?: boolean;
  pm_cash?: boolean;
  pm_card?: boolean;
  pm_voucher?: boolean;
  pm_other?: boolean;
  show_analytics_tab?: boolean;
  show_list_price_to_users?: boolean;
  receipt_template?: string | null;
  receipt_qr_payment_link?: string | null;
  receipt_logo_url?: string | null;
}

export interface StoreFilters {
  search?: string;
  is_active?: boolean;
  page?: number;
  limit?: number;
}

export class StoreModel extends BaseModel {
  private static normalizeStoreRow(store: Store): Store {
    if (store.timezone == null) return store;
    const repaired = repairHtmlEntityOverEncoding(String(store.timezone));
    return { ...store, timezone: repaired };
  }

  // Get available columns from store_settings table (no cache — always fresh so new columns are visible)
  private static async getAvailableSettingsColumns(): Promise<Set<string>> {
    try {
      const query = `
        SELECT column_name
        FROM information_schema.columns
        WHERE table_name = 'store_settings'
          AND table_schema = current_schema()
      `;
      const result = await this.query<{ column_name: string }>(query);
      return new Set(result.rows.map((row: { column_name: string }) => row.column_name));
    } catch (error) {
      console.warn('Could not fetch store_settings columns, using defaults');
      return new Set();
    }
  }

  // Build SELECT clause for store_settings columns dynamically
  private static async buildSettingsSelect(): Promise<string> {
    const availableColumns = await this.getAvailableSettingsColumns();
    const settingsColumns: string[] = [];

    // Always try to select these (they should exist based on schema)
    const columnMap: { [key: string]: string } = {
      currency_code: 'ss.currency_code',
      tax_inclusive: 'ss.tax_inclusive',
      theme: 'ss.theme',
      tax_rate: 'ss.tax_rate',
      receipt_footer: 'ss.receipt_footer',
      auto_backup: 'ss.auto_backup',
      backup_frequency: 'ss.backup_frequency',
      low_stock_threshold: 'ss.low_stock_threshold',
      // Optional columns that might not exist
      show_stock: 'ss.show_stock',
      auto_add_qty: 'ss.auto_add_qty',
      allow_negative: 'ss.allow_negative',
      paper_size: 'ss.paper_size',
      auto_print: 'ss.auto_print',
      receipt_header: 'ss.receipt_header',
      pos_module_type: 'ss.pos_module_type',
      restaurant_table_count: 'ss.restaurant_table_count',
      restaurant_track_guests_per_table: 'ss.restaurant_track_guests_per_table',
      lbp_exchange_rate: 'ss.lbp_exchange_rate',
      label_show_lbp: 'ss.label_show_lbp',
      label_store_name_size: 'ss.label_store_name_size',
      label_product_name_size: 'ss.label_product_name_size',
      label_lbp_size: 'ss.label_lbp_size',
      label_price_size: 'ss.label_price_size',
      label_header_align: 'ss.label_header_align',
      label_header_font_weight: 'ss.label_header_font_weight',
      label_title_align: 'ss.label_title_align',
      label_title_font_weight: 'ss.label_title_font_weight',
      label_lbp_row_align: 'ss.label_lbp_row_align',
      label_lbp_prefix_size: 'ss.label_lbp_prefix_size',
      label_lbp_prefix_weight: 'ss.label_lbp_prefix_weight',
      label_lbp_amount_weight: 'ss.label_lbp_amount_weight',
      label_price_row_align: 'ss.label_price_row_align',
      label_currency_size: 'ss.label_currency_size',
      label_currency_weight: 'ss.label_currency_weight',
      label_price_amount_weight: 'ss.label_price_amount_weight',
      label_section_order: 'ss.label_section_order',
      show_lbp_price: 'ss.show_lbp_price',
      round_lbp_to_1000: 'ss.round_lbp_to_1000',
      lbp_primary_price: 'ss.lbp_primary_price',
      ui_resolution: 'ss.ui_resolution',
      receipt_printer: 'ss.receipt_printer',
      heading_size: 'ss.heading_size',
      body_size: 'ss.body_size',
      label_height_mm: 'ss.label_height_mm',
      label_canvas_elements: 'ss.label_canvas_elements',
      include_delivery_in_drawer: 'ss.include_delivery_in_drawer',
      pm_cash: 'ss.pm_cash',
      pm_card: 'ss.pm_card',
      pm_voucher: 'ss.pm_voucher',
      pm_other: 'ss.pm_other',
      show_analytics_tab: 'ss.show_analytics_tab',
      show_list_price_to_users: 'ss.show_list_price_to_users',
      receipt_template: 'ss.receipt_template',
      receipt_qr_payment_link: 'ss.receipt_qr_payment_link',
      receipt_logo_url: 'ss.receipt_logo_url',
    };

    for (const [column, select] of Object.entries(columnMap)) {
      if (availableColumns.has(column)) {
        settingsColumns.push(select);
      }
    }

    return settingsColumns.length > 0 ? settingsColumns.join(',\n        ') : '';
  }

  static async findAll(filters: StoreFilters = {}): Promise<PaginatedResult<Store>> {
    const { page, limit, offset } = this.getPaginationParams(filters.page, filters.limit);
    
    // Get dynamic settings columns
    const settingsSelect = await this.buildSettingsSelect();
    
    // Build query with dynamic column selection
    let query = `
      SELECT 
        s.store_id,
        s.code,
        s.name,
        s.address,
        s.phone,
        s.timezone,
        s.is_active,
        s.created_at${settingsSelect ? ',\n        ' + settingsSelect : ''}
      FROM stores s
      LEFT JOIN store_settings ss ON s.store_id = ss.store_id
      WHERE 1=1
    `;
    const params: any[] = [];
    let paramCount = 0;

    if (filters.search) {
      paramCount++;
      query += ` AND (
        name ILIKE $${paramCount} OR
        code ILIKE $${paramCount} OR
        address ILIKE $${paramCount}
      )`;
      params.push(`%${filters.search}%`);
    }

    if (filters.is_active !== undefined) {
      paramCount++;
      query += ` AND is_active = $${paramCount}`;
      params.push(filters.is_active);
    }

    // Get total count
    const countQuery = this.buildCountQuery(query);
    const countResult = await this.query(countQuery, params);
    const total = parseInt(countResult.rows[0].count, 10);

    // Add pagination
    paramCount++;
    query += ` ORDER BY created_at DESC LIMIT $${paramCount}`;
    params.push(limit);
    paramCount++;
    query += ` OFFSET $${paramCount}`;
    params.push(offset);

    const result = await this.query<Store>(query, params);
    const rows = result.rows.map((row) => this.normalizeStoreRow(row));
    return this.buildPaginatedResult(rows, total, page, limit);
  }

  static async findById(storeId: string): Promise<Store | null> {
    // Get dynamic settings columns
    const settingsSelect = await this.buildSettingsSelect();
    
    // Build query with dynamic column selection
    const query = `
      SELECT 
        s.store_id,
        s.code,
        s.name,
        s.address,
        s.phone,
        s.timezone,
        s.is_active,
        s.created_at${settingsSelect ? ',\n        ' + settingsSelect : ''}
      FROM stores s
      LEFT JOIN store_settings ss ON s.store_id = ss.store_id
      WHERE s.store_id = $1
    `;
    const result = await this.query<Store>(query, [storeId]);
    const row = result.rows[0];
    return row ? this.normalizeStoreRow(row) : null;
  }

  // Get store settings (alias for findById, but explicit for clarity)
  static async getStoreSettings(storeId: string): Promise<Store | null> {
    return this.findById(storeId);
  }

  static async create(store: Partial<Store>): Promise<Store> {
    // Only use columns that exist: store_id, code, name, address, timezone, is_active, created_at
    const query = `
      INSERT INTO stores (code, name, address, phone, timezone, is_active)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `;
    const values = [
      store.code,
      store.name,
      store.address || null,
      store.phone ?? null,
      store.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
      store.is_active !== undefined ? store.is_active : true,
    ];
    const result = await this.query<Store>(query, values);
    return this.normalizeStoreRow(result.rows[0]);
  }

  static async update(storeId: string, updates: Partial<Store>): Promise<Store> {
    const fields: string[] = [];
    const values: any[] = [];
    let paramCount = 0;

    // Only update columns that exist in the database:
    // Existing: store_id, code, name, address, phone, timezone, is_active, created_at
    // Skip: email, updated_at, currency_code, tax_inclusive, theme,
    //       tax_rate, receipt_footer, auto_backup, backup_frequency

    if (updates.code !== undefined) {
      paramCount++;
      fields.push(`code = $${paramCount}`);
      values.push(updates.code);
    }
    if (updates.name !== undefined) {
      paramCount++;
      fields.push(`name = $${paramCount}`);
      values.push(updates.name);
    }
    if (updates.address !== undefined) {
      paramCount++;
      fields.push(`address = $${paramCount}`);
      values.push(updates.address);
    }
    if (updates.phone !== undefined) {
      paramCount++;
      fields.push(`phone = $${paramCount}`);
      values.push(updates.phone);
    }
    if (updates.timezone !== undefined) {
      paramCount++;
      fields.push(`timezone = $${paramCount}`);
      values.push(updates.timezone);
    }
    if (updates.is_active !== undefined) {
      paramCount++;
      fields.push(`is_active = $${paramCount}`);
      values.push(updates.is_active);
    }

    // Skip all other fields as they don't exist in the database

    if (fields.length === 0) {
      const row = await this.findById(storeId);
      if (!row) {
        throw new Error('Store not found');
      }
      return row;
    }

    paramCount++;
    values.push(storeId);

    const query = `
      UPDATE stores
      SET ${fields.join(', ')}
      WHERE store_id = $${paramCount}
      RETURNING *
    `;
    const result = await this.query<Store>(query, values);
    return this.normalizeStoreRow(result.rows[0]);
  }

  static async delete(storeId: string): Promise<boolean> {
    const query = 'DELETE FROM stores WHERE store_id = $1';
    const result = await this.query(query, [storeId]);
    return result.rowCount !== null && result.rowCount > 0;
  }
}




