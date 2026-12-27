import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import Module from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { Client } from 'pg';

/**
 * Upgrades databases as old versions left them, and restores backups.
 * Needs a throwaway PostgreSQL server (npm run test:db starts one):
 *   UPGRADE_TEST_SERVER_URL=postgres://user:pass@127.0.0.1:5499
 * It creates and drops databases, so it never falls back to .env.
 */
const server = process.env.UPGRADE_TEST_SERVER_URL;
const skip = !server && 'UPGRADE_TEST_SERVER_URL is not set';
const root = path.resolve(__dirname, '../../..');
const migrationsDir = path.join(root, 'database/migrations');
const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
const upTo = (n: number) => files.filter((f) => Number(f.slice(0, 3)) <= n);
const LBP = '016_add_show_lbp_price_to_settings.sql'; // came after 4.0.9
const v406 = upTo(15);
const v409 = upTo(19).filter((f) => f !== LBP);
const v410 = [...upTo(43), 'performance_indexes.sql'];

async function withDb<T>(db: string, fn: (c: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: `${server}/${db}` });
  await client.connect();
  try { return await fn(client); } finally { await client.end(); }
}
const query = (db: string, sql: string) => withDb(db, async (c) => (await c.query(sql)).rows);

function migrate(db: string): Promise<{ code: number | null; output: string }> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--import', 'tsx', 'src/scripts/migrate.ts'], {
      cwd: path.join(root, 'backend'), env: { ...process.env, DATABASE_URL: `${server}/${db}` },
    });
    let output = '';
    child.stdout.on('data', (d) => { output += d; });
    child.stderr.on('data', (d) => { output += d; });
    child.on('close', (code) => resolve({ code, output }));
  });
}

/** A shop as an old version left it, with some data. Old versions kept no history. */
async function oldShop(db: string, applied: string[], options: { purchasing?: boolean; history?: boolean } = {}) {
  await query('postgres', `CREATE DATABASE ${db}`);
  await withDb(db, async (c) => {
    for (const file of applied) {
      let sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      if (options.purchasing === false) {
        if (file.startsWith('005_')) continue;
        sql = sql.replace(/^ALTER TABLE purchase_order_items.*$/gm, '');
      }
      await c.query(sql);
    }
    if (options.history) {
      await c.query('CREATE TABLE migrations (id SERIAL PRIMARY KEY, name VARCHAR(255) NOT NULL UNIQUE, executed_at TIMESTAMPTZ DEFAULT now())');
      for (const file of applied) await c.query('INSERT INTO migrations (name) VALUES ($1)', [file]);
    }
    await c.query(`INSERT INTO stores (code, name) VALUES ('S1', 'Old Shop')`);
    await c.query(`INSERT INTO store_settings (store_id) SELECT store_id FROM stores ON CONFLICT DO NOTHING`);
    await c.query(`INSERT INTO products (name, list_price, sale_price) SELECT 'P' || g, 10, 15 FROM generate_series(1, 200) g`);
    await c.query(`INSERT INTO stock_movements (store_id, product_id, qty, reason) SELECT store_id, product_id, 3, 'purchase' FROM stores, products`);
  });
}

const schema = (db: string) => query(db, `
  SELECT 'column ' || c.table_name || '.' || c.column_name || ' ' || c.udt_name || ' ' || coalesce(c.numeric_scale::text, '') || ' ' || c.is_nullable AS item
    FROM information_schema.columns c WHERE c.table_schema = 'public'
  UNION ALL SELECT 'enum ' || t.typname || ' ' || e.enumlabel FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
  UNION ALL SELECT 'index ' || indexname FROM pg_indexes WHERE schemaname = 'public'
  UNION ALL SELECT 'trigger ' || tgrelid::regclass || ' ' || tgname FROM pg_trigger WHERE NOT tgisinternal
  ORDER BY 1`).then((rows) => rows.map((r) => r.item as string));

async function assertUpgraded(db: string, expected: string[]) {
  const { code, output } = await migrate(db);
  assert.equal(code, 0, output);
  assert.deepEqual(await schema(db), expected);
  const [row] = await query(db, `SELECT (SELECT count(*) FROM products)::int AS products, (SELECT count(*) FROM stock_movements)::int AS moves,
    (SELECT count(*) FROM products WHERE margin_pct = 50)::int AS margins, (SELECT name FROM stores) AS store,
    (SELECT count(*) FROM migrations)::int AS migrations`);
  assert.deepEqual({ products: row.products, moves: row.moves, store: row.store, migrations: row.migrations },
    { products: 200, moves: 200, store: 'Old Shop', migrations: files.length });
  return row;
}

describe('upgrades from old versions', { skip, concurrency: 4 }, () => {
  let fresh: string[];
  before(async () => {
    const { code, output } = await migrate('fresh_test');
    assert.equal(code, 0, output);
    fresh = await schema('fresh_test');
  });

  test('4.0.6, which never had 016 to 019', async () => {
    await oldShop('v406_test', v406);
    const row = await assertUpgraded('v406_test', fresh);
    assert.equal(row.margins, 200);
  });

  test('4.0.6 without the purchase order tables', async () => {
    await oldShop('v406np_test', v406, { purchasing: false });
    await assertUpgraded('v406np_test', fresh);
  });

  test('4.0.9 that already failed to update to 4.1.0', async () => {
    await oldShop('v409_test', v409);
    await query('v409_test', `CREATE TABLE migrations (id SERIAL PRIMARY KEY, name VARCHAR(255) NOT NULL UNIQUE, executed_at TIMESTAMPTZ DEFAULT now());
      CREATE TABLE orders (id SERIAL PRIMARY KEY, customer_id INTEGER NOT NULL, total_amount NUMERIC(10,2) NOT NULL, order_date TIMESTAMPTZ DEFAULT now(), status VARCHAR(50) DEFAULT 'pending');`);
    await assertUpgraded('v409_test', fresh);
  });

  test('4.0.9 with only some of the 005 tables', async () => {
    await oldShop('v409p_test', v409);
    await query('v409p_test', 'DROP TABLE system_backups, product_books CASCADE');
    await assertUpgraded('v409p_test', fresh);
  });

  test('4.1.0, and a second start changes nothing', async () => {
    await oldShop('v410_test', v410, { history: true });
    await assertUpgraded('v410_test', fresh);
    await assertUpgraded('v410_test', fresh);
  });

  test('two tills starting the new version together', async () => {
    await oldShop('two_test', v409);
    const results = await Promise.all([migrate('two_test'), migrate('two_test')]);
    for (const { code, output } of results) assert.equal(code, 0, output);
    assert.deepEqual(await schema('two_test'), fresh);
  });

  test('a new shop gets the time zone of its computer, and an old shop keeps its own', async () => {
    assert.equal((await migrate('newshop_test')).code, 0);
    const code = await new Promise((resolve) => {
      const { hostname, port, username } = new URL(server!);
      spawn(process.execPath, ['--import', 'tsx', 'src/scripts/initializeStore.ts', 'Sydney Shop'], {
        cwd: path.join(root, 'backend'),
        env: { ...process.env, TZ: 'Australia/Sydney', DATABASE_URL: '', DB_HOST: hostname, DB_PORT: port, DB_USER: username, DB_PASSWORD: 'x', DB_NAME: 'newshop_test' },
      }).on('close', resolve);
    });
    assert.equal(code, 0);
    assert.deepEqual(await query('newshop_test', 'SELECT name, timezone FROM stores'), [{ name: 'Sydney Shop', timezone: 'Australia/Sydney' }]);
    await query('newshop_test', `INSERT INTO stores (code, name) VALUES ('X', 'No zone')`);
    assert.equal((await query('newshop_test', `SELECT timezone FROM stores WHERE code = 'X'`))[0].timezone, null);

    await oldShop('zone_test', v409);
    assert.equal((await migrate('zone_test')).code, 0);
    assert.equal((await query('zone_test', 'SELECT timezone FROM stores'))[0].timezone, 'Asia/Beirut');
  });

  test('menus an old version kept in the settings are not deleted', async () => {
    await oldShop('menus_test', v409);
    await query('menus_test', `ALTER TABLE store_settings ADD COLUMN restaurant_menus JSONB NOT NULL DEFAULT '[]'; UPDATE store_settings SET restaurant_menus = '[{"name":"Lunch"}]'`);
    const { code, output } = await migrate('menus_test');
    assert.equal(code, 0, output);
    assert.equal((await query('menus_test', 'SELECT restaurant_menus FROM store_settings'))[0].restaurant_menus[0].name, 'Lunch');
  });

  test('a failure while checking an old database leaves it as it was', async () => {
    await oldShop('fail_test', v406, { purchasing: false });
    await query('fail_test', 'CREATE VIEW suppliers AS SELECT 1 AS x');
    const before = await schema('fail_test');
    const { code, output } = await migrate('fail_test');
    assert.equal(code, 1, output);
    assert.match(output, /❌ Failed to execute migration 005_/);
    const now = (await schema('fail_test')).filter((i) => !/ migrations/.test(i) && !/migrations_/.test(i));
    assert.deepEqual(now, before);
    assert.equal((await query('fail_test', 'SELECT count(*)::int AS n FROM migrations'))[0].n, 0);
  });
});

describe('backup and restore', { skip }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chapter-one-backup-test-'));
  const url = server ? new URL(server) : null;
  const config = { host: url?.hostname, port: url?.port, user: url?.username, password: 'x', database: 'shop_test' };
  let backup: typeof import('../../../updater/dbBackup');
  let file: string;

  before(async () => {
    // The logger needs Electron.
    const load = (Module as any)._load;
    (Module as any)._load = function (name: string, ...rest: unknown[]) {
      return name.endsWith('config/logger') ? { info() {}, warn() {}, error() {} } : load.call(this, name, ...rest);
    };
    backup = require('../../../updater/dbBackup');
    await query('postgres', 'CREATE DATABASE shop_test');
    await query('shop_test', `CREATE TABLE sales AS SELECT g AS id, 'بيع ' || g AS note FROM generate_series(1, 1000) g`);
    const result = await backup.createBackup(config, dir, 'one');
    assert.equal(result.success, true, result.error);
    file = result.backupPath;
  });
  after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const rows = async (db: string) => (await query(db, 'SELECT count(*)::int AS n FROM sales'))[0].n;
  const databases = async () => (await query('postgres', `SELECT datname FROM pg_database WHERE datname LIKE 'shop_test%' ORDER BY 1`)).map((r) => r.datname);

  test('puts the backup back and keeps the replaced database', async () => {
    await query('shop_test', 'DELETE FROM sales WHERE id > 10');
    assert.deepEqual(await backup.restoreBackup(config, file), { success: true });
    assert.equal(await rows('shop_test'), 1000);
    assert.equal(await rows('shop_test_before_restore'), 10);
    assert.equal((await query('shop_test', 'SELECT note FROM sales WHERE id = 7'))[0].note, 'بيع 7');
  });

  test('works a second time', async () => {
    assert.deepEqual(await backup.restoreBackup(config, file), { success: true });
    assert.equal(await rows('shop_test_before_restore'), 1000);
  });

  test('a backup the server rejects leaves the shop untouched', async () => {
    const bad = path.join(dir, 'bad.sql');
    fs.writeFileSync(bad, 'SET unknown_newer_setting = 0;\n' + fs.readFileSync(file, 'utf8'));
    assert.equal((await backup.restoreBackup(config, bad)).success, false);
    assert.equal(await rows('shop_test'), 1000);
    assert.deepEqual(await databases(), ['shop_test', 'shop_test_before_restore']);
  });

  test('a cut-off backup file is refused', async () => {
    const cut = path.join(dir, 'cut.sql');
    fs.writeFileSync(cut, fs.readFileSync(file, 'utf8').slice(0, 2000));
    assert.match((await backup.restoreBackup(config, cut)).error, /incomplete/);
    assert.equal(await rows('shop_test'), 1000);
  });

  test('another till still connected: nothing is replaced', async () => {
    await withDb('shop_test', async (till) => {
      await till.query('INSERT INTO sales VALUES (1001)');
      assert.match((await backup.restoreBackup(config, file)).error, /still using/);
      assert.equal((await till.query('SELECT count(*)::int AS n FROM sales')).rows[0].n, 1001);
    });
    assert.deepEqual(await databases(), ['shop_test', 'shop_test_before_restore']);
  });

  test('the backup program matches the server version', () => {
    const list = [{ major: 18, file: 'a18' }, { major: 16, file: 'a16' }, { major: 14, file: 'a14' }];
    assert.equal(backup.choosePgDump(list, 16), 'a16');
    assert.equal(backup.choosePgDump(list, 15), 'a16');
    assert.equal(backup.choosePgDump(list, 19), null);
    assert.equal(backup.choosePgDump(list, null), 'a18');
  });
});

describe('automatic update switch', () => {
  const calls: string[] = [];
  const statuses: string[] = [];
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'chapter-one-updates-test-'));
  const listeners: Record<string, (info: any) => void> = {};
  let load: any;
  let manager: any;
  before(async () => {
    load = (Module as any)._load;
    const updater = { on: (n: string, f: any) => { listeners[n] = f; }, checkForUpdates: async () => { calls.push('check'); }, quitAndInstall: () => { calls.push('install'); } };
    (Module as any)._load = function (name: string, ...rest: unknown[]) {
      if (name.endsWith('config/logger')) return { info() {}, warn() {}, error() {}, debug() {} };
      if (name === 'electron') return { app: { isPackaged: true, getVersion: () => '1.0.0', getPath: () => userData } };
      if (name === 'electron-updater') return { autoUpdater: updater };
      if (name === 'dns') return { resolve: (_h: string, cb: (e: unknown) => void) => cb(null) };
      return load.call(this, name, ...rest);
    };
    manager = require('../../../updater/updateManager');
    fs.writeFileSync(path.join(userData, 'update-settings.json'), '{"autoUpdate":false}');
    await manager.init({ isDestroyed: () => false, webContents: { send: (_c: string, s: any) => statuses.push(s.status) } }, null, null, []);
  });
  after(() => { (Module as any)._load = load; fs.rmSync(userData, { recursive: true, force: true }); });
  const settle = () => new Promise((r) => setTimeout(r, 20));

  test('off: starting the app checks nothing', () => {
    assert.deepEqual(calls, []);
    assert.equal(manager.getLastStatus().status, 'off');
  });
  test('off: an admin can still check by hand', async () => {
    await manager.check();
    assert.deepEqual(calls, ['check']);
    // The latest release can be older than this app: the screen shows what is installed.
    listeners['update-not-available']({ version: '0.9.0' });
    assert.deepEqual(manager.getLastStatus(), { status: 'up-to-date', version: '1.0.0' });
  });
  test('turning it on checks at once and is remembered', async () => {
    assert.equal(manager.setAutoUpdate(true), true);
    await settle();
    assert.deepEqual(calls, ['check', 'check']);
    assert.equal(JSON.parse(fs.readFileSync(path.join(userData, 'update-settings.json'), 'utf8')).autoUpdate, true);
  });
  test('a downloaded update waits for a click', async () => {
    listeners['update-downloaded']({ version: '2.0.0' });
    await manager.check();
    assert.deepEqual(manager.getLastStatus(), { status: 'ready', version: '2.0.0' });
    assert.equal(calls.includes('install'), false);
  });
  test('on when it was never set', () => {
    fs.rmSync(path.join(userData, 'update-settings.json'));
    assert.equal(manager.getAutoUpdate(), true);
  });
});
