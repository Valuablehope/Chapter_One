import type { Client } from 'pg';
import * as fs from 'fs';
import * as path from 'path';

// Databases from before 4.1.0 have no record of which migrations they had, and
// different old versions stopped at different points (4.0.6 at 015, 4.0.9 at
// 019, some without the 005 tables). So each early migration is judged by what
// the database really contains: "already there" is recorded, anything missing is run.

const table = (name: string) =>
  `EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name = '${name}')`;
const column = (tableName: string, name: string) =>
  `EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = '${tableName}' AND column_name = '${name}')`;
const enumValue = (type: string, value: string) =>
  `EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = '${type}' AND e.enumlabel = '${value}')`;
const threeDecimals = (tableName: string, name: string) =>
  `EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = '${tableName}'
    AND column_name = '${name}' AND data_type = 'numeric' AND numeric_scale >= 3)`;
const all = (...checks: string[]) => checks.join(' AND ');

const restaurantColumns = all(
  ...['pos_module_type', 'restaurant_table_count', 'restaurant_track_guests_per_table'].map((c) => column('store_settings', c))
);

// null = safe to repeat, so always run it.
const ALREADY_APPLIED: Array<[file: string, check: string | null]> = [
  ['000_base_schema.sql', table('app_users')],
  ['001_create_receipt_counters.sql', table('daily_receipt_counters')],
  ['002_ensure_stock_balances_table.sql', table('stock_balances')],
  ['003_add_fulltext_search.sql', column('products', 'name_tsvector')],
  ['004_add_client_sale_id.sql', column('sales', 'client_sale_id')],
  ['005_restore_missing_tables.sql', all(...[
    'authors', 'publishers', 'books', 'book_authors', 'book_categories', 'product_books',
    'suppliers', 'purchase_orders', 'purchase_order_items', 'licenses', 'device_activations',
    'license_validations', 'system_logs', 'system_backups', 'notification_prefs', 'analytics_settings',
  ].map(table))],
  ['006_add_missing_store_settings_columns.sql', all(
    ...['show_stock', 'auto_add_qty', 'allow_negative', 'paper_size', 'auto_print', 'receipt_header'].map((c) => column('store_settings', c)))],
  ['007_store_pos_module_and_restaurant_menus.sql', restaurantColumns],
  ['008_ensure_public_store_settings_restaurant_columns.sql', restaurantColumns],
  ['009_add_restaurant_sales_context.sql', all(table('restaurant_table_sessions'), table('restaurant_sale_context'))],
  ['010_restaurant_menus_table.sql', null],
  ['011_drop_legacy_store_settings_restaurant_menus.sql', `NOT ${column('store_settings', 'restaurant_menus')}`],
  ['012_add_product_unit_of_measure.sql', null],
  ['013_add_product_types.sql', table('product_types')],
  ['014_move_display_on_pos.sql', all(column('product_types', 'display_on_pos'), `NOT ${column('products', 'display_on_pos')}`)],
  ['015_alter_qty_to_numeric.sql', all(
    threeDecimals('sale_items', 'qty'), threeDecimals('stock_balances', 'qty_on_hand'), threeDecimals('stock_movements', 'qty'),
    threeDecimals('purchase_order_items', 'qty_ordered'), threeDecimals('purchase_order_items', 'qty_received'))],
  ['016_add_margin_pct_to_products.sql', column('products', 'margin_pct')],
  ['017_add_cancelled_to_sale_status.sql', enumValue('sale_status', 'cancelled')],
  ['018_add_cancelled_to_movement_reason.sql', enumValue('movement_reason', 'cancelled')],
  ['019_add_lbp_exchange_rate.sql', column('store_settings', 'lbp_exchange_rate')],
];

/** Menus an old shop stored in store_settings. 011 deletes that column, so keep it while it holds any. */
async function oldMenusInUse(client: Client): Promise<boolean> {
  if (!(await client.query(`SELECT ${column('store_settings', 'restaurant_menus')} AS ok`)).rows[0].ok) return false;
  const res = await client.query(
    `SELECT EXISTS (SELECT 1 FROM store_settings WHERE restaurant_menus::text NOT IN ('[]', 'null', '{}')) AS ok`
  );
  return res.rows[0].ok;
}

/**
 * Brings a database with no migration history up to 019. One transaction: a
 * failure leaves the database, and its empty history, exactly as they were.
 */
export async function adoptLegacyDatabase(client: Client, migrationsDir: string): Promise<void> {
  let present = 0;
  let current = '';
  await client.query('BEGIN');
  try {
    for (const [file, check] of ALREADY_APPLIED) {
      current = file;
      const applied = check !== null && (await client.query(`SELECT (${check}) AS ok`)).rows[0].ok;
      if (applied) {
        present++;
      } else if (file.startsWith('011_') && (await oldMenusInUse(client))) {
        console.warn(`Keeping store_settings.restaurant_menus: it still holds menus from the old version.`);
      } else {
        console.log(`Old database needs ${file}. Executing...`);
        await client.query(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
      }
      await client.query('INSERT INTO migrations (name) VALUES ($1)', [file]);
    }
    await client.query('COMMIT');
  } catch (err: any) {
    await client.query('ROLLBACK');
    console.error(`❌ Failed to execute migration ${current}: ${err?.message || err}`);
    throw new Error(`Migration "${current}" failed: ${err?.message || err}`);
  }
  console.log(`✅ Old database checked: ${present} early migrations already present, ${ALREADY_APPLIED.length - present} applied.`);
}
