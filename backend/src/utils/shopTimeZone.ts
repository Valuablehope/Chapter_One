import { repairHtmlEntityOverEncoding } from './sanitize';

type Queryable = { query: (sql: string, params: any[]) => Promise<{ rows: any[] }> };

/**
 * The shop's time zone, for working out which day something happened on.
 * Falls back to this computer's when the shop has none, or one that doesn't
 * exist (PostgreSQL would refuse the whole query).
 */
export async function getShopTimeZone(db: Queryable, storeId: string): Promise<string> {
  const { rows } = await db.query('SELECT timezone FROM stores WHERE store_id = $1', [storeId]);
  const saved = repairHtmlEntityOverEncoding(String(rows[0]?.timezone ?? '')).trim();
  try {
    if (saved) return new Intl.DateTimeFormat('en', { timeZone: saved }).resolvedOptions().timeZone;
  } catch {
    // Not a real time zone
  }
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}
