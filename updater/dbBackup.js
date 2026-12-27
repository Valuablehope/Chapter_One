const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const logger = require('../config/logger');

// Finds a PostgreSQL program (pg_dump.exe, psql.exe) in the usual Windows
// folders, newest version first: [{ major, file }].
function findPgBinaries(binaryName) {
  const found = [];
  const programFileDirs = [
    process.env['ProgramFiles'] || 'C:\\Program Files',
    process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
  ];
  for (const base of programFileDirs) {
    const pgRoot = path.join(base, 'PostgreSQL');
    if (!fs.existsSync(pgRoot)) continue;
    for (const version of fs.readdirSync(pgRoot)) {
      const file = path.join(pgRoot, version, 'bin', binaryName);
      if (/^\d/.test(version) && fs.existsSync(file)) found.push({ major: parseInt(version, 10), file });
    }
  }
  return found.sort((a, b) => b.major - a.major);
}

function findPsql() {
  return findPgBinaries('psql.exe')[0]?.file ?? null;
}

// pg_dump must be at least as new as the server, and a dump made by a newer
// one can hold settings the server rejects on restore. So take the closest.
function choosePgDump(binaries, serverMajor) {
  if (!serverMajor) return binaries[0]?.file ?? null;
  return binaries.filter((b) => b.major >= serverMajor).pop()?.file ?? null;
}

// Resolves connection details from a dbConfig object, preferring individual
// fields and falling back to parsing a connectionString. Shared by
// createBackup and restoreBackup so both agree on the same target database.
function resolveConnection(dbConfig) {
  let host = dbConfig.host || 'localhost';
  let port = String(dbConfig.port || '5432');
  let user = dbConfig.user || 'postgres';
  let password = dbConfig.password || '';
  let database = dbConfig.database;

  if (!database && dbConfig.connectionString) {
    try {
      const url = new URL(dbConfig.connectionString);
      host = url.hostname || host;
      port = url.port || port;
      user = decodeURIComponent(url.username) || user;
      password = decodeURIComponent(url.password) || password;
      database = url.pathname.slice(1) || database;
    } catch {
      logger.warn('Could not parse connectionString; using individual config vars.');
    }
  }

  return { host, port, user, password, database };
}

function buildTimestamp() {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`
  );
}

/**
 * Creates a plain-SQL pg_dump backup of the application database onto the
 * client's Desktop. Returns { success, backupPath?, error? }.
 *
 * @param {object} dbConfig  { host, port, user, password, database, connectionString? }
 * @param {string} desktopPath  Absolute path to the user's Desktop directory.
 * @param {string} [timestamp]  Pass the same timestamp used elsewhere (e.g. an uploads
 *   stash taken alongside this backup) so the two files are easy to pair up.
 */
async function createBackup(dbConfig, desktopPath, timestamp) {
  logger.info('Starting pre-update database backup...');

  const { host, port, user, password, database } = resolveConnection(dbConfig);

  if (!database) {
    const msg = 'Database name could not be determined from config. Backup skipped.';
    logger.warn(msg);
    return { success: false, error: msg };
  }

  const psql = findPsql();
  const serverMajor = psql ? await getServerMajor(psql, { host, port, user, password, database }) : null;
  const pgDump = choosePgDump(findPgBinaries('pg_dump.exe'), serverMajor);
  if (!pgDump) {
    const msg = serverMajor
      ? `No pg_dump for PostgreSQL ${serverMajor} or newer was found on this computer.`
      : 'pg_dump was not found in any PostgreSQL installation directory.';
    logger.warn(msg);
    return { success: false, error: msg };
  }
  logger.info(`Using pg_dump: ${pgDump}`);

  const fileName = `chapter_one_backup_${timestamp || buildTimestamp()}.sql`;
  const backupPath = path.join(desktopPath, fileName);

  const args = [
    '-h', host,
    '-p', port,
    '-U', user,
    '-d', database,
    '-F', 'p',           // plain SQL — human-readable, no special restore tool needed
    '--no-password',     // password supplied via PGPASSWORD env var
    '-f', backupPath,
  ];

  const env = { ...process.env, PGPASSWORD: password };

  return new Promise((resolve) => {
    execFile(pgDump, args, { env, timeout: 900_000 }, (err, _stdout, stderr) => {
      if (err) {
        const detail = stderr ? stderr.trim() : err.message;
        logger.error(`Backup failed: ${detail}`);
        resolve({ success: false, error: detail });
      } else if (!isCompleteDump(backupPath)) {
        logger.error(`Backup file is incomplete: ${backupPath}`);
        resolve({ success: false, error: 'The backup file is incomplete.' });
      } else {
        logger.info(`Backup created successfully at: ${backupPath}`);
        resolve({ success: true, backupPath });
      }
    });
  });
}

function runPsql(psql, conn, args, timeoutMs) {
  const base = ['-X', '-h', conn.host, '-p', conn.port, '-U', conn.user, '-d', conn.database, '--no-password', '-v', 'ON_ERROR_STOP=1'];
  const env = { ...process.env, PGPASSWORD: conn.password };
  return new Promise((resolve) => {
    execFile(psql, [...base, ...args], { env, timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) resolve({ success: false, error: stderr ? stderr.trim() : err.message });
      else resolve({ success: true, output: stdout.trim() });
    });
  });
}

async function getServerMajor(psql, conn) {
  const res = await runPsql(psql, conn, ['-At', '-c', 'SHOW server_version_num'], 30_000);
  return res.success ? Math.floor(Number(res.output) / 10000) || null : null;
}

// pg_dump writes this line last, so a cut-off file (full disk, killed process) lacks it.
function isCompleteDump(file) {
  const size = fs.statSync(file).size;
  const tail = Buffer.alloc(Math.min(size, 1024));
  const fd = fs.openSync(file, 'r');
  try {
    fs.readSync(fd, tail, 0, tail.length, size - tail.length);
  } finally {
    fs.closeSync(fd);
  }
  return tail.toString('utf8').includes('PostgreSQL database dump complete');
}

const quoteIdent = (name) => `"${name.replace(/"/g, '""')}"`;

// PostgreSQL cuts names at 63 bytes, so keep room for the suffix.
const siblingName = (database, suffix) => `${Buffer.from(database).subarray(0, 45).toString('utf8')}${suffix}`;

/**
 * Restores a backup made by createBackup, after a failed update.
 *
 * The backup is loaded into a new database first. Only when that worked do the
 * two swap names, in one step, so there is a complete database at every moment.
 * The replaced one is kept as "<name>_before_restore" (only the latest).
 *
 * Another till still connected makes the swap fail and changes nothing: it may
 * have made sales since the backup, and restoring would lose them.
 *
 * Returns { success, error? }. On failure the current database is untouched.
 *
 * @param {object} dbConfig  Same shape as createBackup's dbConfig.
 * @param {string} backupFilePath  Absolute path to the .sql dump to restore.
 */
async function restoreBackup(dbConfig, backupFilePath) {
  logger.warn(`Starting automatic database restore from: ${backupFilePath}`);
  const fail = (error) => {
    logger.error(`Restore failed: ${error}`);
    return { success: false, error };
  };

  if (!fs.existsSync(backupFilePath)) return fail(`Backup file not found: ${backupFilePath}`);
  if (!isCompleteDump(backupFilePath)) return fail('The backup file is incomplete.');
  const psql = findPsql();
  if (!psql) return fail('psql not found in any PostgreSQL installation directory.');
  const conn = resolveConnection(dbConfig);
  if (!conn.database) return fail('Database name could not be determined from config.');

  const admin = { ...conn, database: 'postgres' };
  const current = quoteIdent(conn.database);
  const incomingName = siblingName(conn.database, '_restoring');
  const incoming = quoteIdent(incomingName);
  const replaced = quoteIdent(siblingName(conn.database, '_before_restore'));

  const cleared = await runPsql(psql, admin, ['-c', `DROP DATABASE IF EXISTS ${incoming}`], 60_000);
  if (!cleared.success) return fail(cleared.error);
  // Same encoding and language rules as the original.
  const created = await runPsql(psql, admin, ['-At', '-c',
    `SELECT format('CREATE DATABASE %I TEMPLATE template0 ENCODING %L LC_COLLATE %L LC_CTYPE %L', '${incomingName.replace(/'/g, "''")}',
       pg_encoding_to_char(encoding), datcollate, datctype) FROM pg_database WHERE datname = '${conn.database.replace(/'/g, "''")}'`], 30_000);
  if (!created.success || !created.output) return fail(created.error || 'The current database was not found.');
  const made = await runPsql(psql, admin, ['-c', created.output], 60_000);
  if (!made.success) return fail(made.error);

  const loaded = await runPsql(psql, { ...conn, database: incomingName }, ['-q', '-f', backupFilePath], 1_800_000);
  if (!loaded.success) {
    await runPsql(psql, admin, ['-c', `DROP DATABASE IF EXISTS ${incoming}`], 60_000);
    return fail(`The backup could not be loaded: ${loaded.error}`);
  }

  const inUse = await runPsql(psql, admin, ['-At', '-c',
    `SELECT count(*) FROM pg_stat_activity WHERE datname = '${conn.database.replace(/'/g, "''")}'`], 30_000);
  if (!inUse.success || inUse.output !== '0') {
    await runPsql(psql, admin, ['-c', `DROP DATABASE IF EXISTS ${incoming}`], 60_000);
    return fail(inUse.error || 'Another till or program is still using the database.');
  }
  const old = await runPsql(psql, admin, ['-c', `DROP DATABASE IF EXISTS ${replaced}`], 60_000);
  const swapped = old.success
    ? await runPsql(psql, admin, ['-c', `BEGIN; ALTER DATABASE ${current} RENAME TO ${replaced}; ALTER DATABASE ${incoming} RENAME TO ${current}; COMMIT;`], 60_000)
    : old;
  if (!swapped.success) {
    await runPsql(psql, admin, ['-c', `DROP DATABASE IF EXISTS ${incoming}`], 60_000);
    return fail(`The restored database could not be put in place: ${swapped.error}`);
  }

  logger.info(`Database restored successfully from: ${backupFilePath}`);
  return { success: true };
}

module.exports = { createBackup, restoreBackup, buildTimestamp, choosePgDump };
