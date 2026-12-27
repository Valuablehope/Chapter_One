// Runs the backend tests that need PostgreSQL on a throwaway server of their
// own. Never touches an installed PostgreSQL service or the database in .env.
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

const backend = path.join(__dirname, '../backend');

function findBin() {
  if (process.env.PGBIN) return process.env.PGBIN;
  const root = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'PostgreSQL');
  const versions = fs.existsSync(root) ? fs.readdirSync(root).filter((v) => /^\d+$/.test(v)) : [];
  const newest = versions.sort((a, b) => b - a)[0];
  if (!newest) throw new Error('PostgreSQL was not found. Set PGBIN to its bin folder.');
  return path.join(root, newest, 'bin');
}

const freePort = () => new Promise((resolve) => {
  const server = net.createServer().listen(0, '127.0.0.1', () => {
    const { port } = server.address();
    server.close(() => resolve(port));
  });
});

(async () => {
  const bin = findBin();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chapter-one-test-'));
  const data = path.join(dir, 'data');
  const port = await freePort();
  const run = (name, args) => execFileSync(path.join(bin, name), args, { stdio: 'ignore' });
  let started = false;
  let code = 1;
  try {
    run('initdb', ['-D', data, '-U', 'tester', '-A', 'trust', '-E', 'UTF8', '--locale=C', '--no-sync']);
    run('pg_ctl', ['-D', data, '-l', path.join(dir, 'log.txt'), '-o', `-p ${port} -c listen_addresses=127.0.0.1 -c fsync=off`, '-w', 'start']);
    started = true;
    const base = `postgres://tester:x@127.0.0.1:${port}`;
    const npm = (script, env) => spawnSync('npm', ['run', script], { cwd: backend, stdio: 'inherit', shell: true, env: { ...process.env, ...env } }).status;
    code = npm('migrate', { DATABASE_URL: `${base}/linkly_test` })
      || npm('test', { LINKLY_TEST_DATABASE_URL: `${base}/linkly_test`, UPGRADE_TEST_SERVER_URL: base });
  } finally {
    if (started) run('pg_ctl', ['-D', data, '-m', 'immediate', '-w', 'stop']);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  process.exit(code ?? 1);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
