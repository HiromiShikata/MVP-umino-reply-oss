import { execFileSync, spawn } from 'node:child_process';
import { closeSync, copyFileSync, mkdirSync, openSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const [port, state, persistTo] = process.argv.slice(2);

if (!/^\d+$/.test(port) || !['released', 'unreleased'].includes(state) || persistTo === undefined) {
  throw new Error('usage: start-product.mjs <port> <state> <persist-to>');
}

const persistPath = resolve(persistTo);
mkdirSync(persistPath, { recursive: true });
const run = (command, args) => execFileSync(command, args, { cwd: root, stdio: 'inherit' });
const seedLock = `${persistPath}.seed-lock`;
let seedLockHandle;
while (seedLockHandle === undefined) {
  try {
    seedLockHandle = openSync(seedLock, 'wx');
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    await new Promise((resolveWait) => setTimeout(resolveWait, 100));
  }
}

try {
  rmSync(resolve(root, '.local/seed-accounts.json'), { force: true });
  run('npx', ['wrangler', 'd1', 'migrations', 'apply', 'sample-kobo-reply', '--local', '--persist-to', persistPath]);
  run('npx', ['tsx', 'scripts/seed-local.ts', '--local', '--persist-to', persistPath]);
  copyFileSync(resolve(root, '.local/seed-accounts.json'), resolve(persistPath, '../', `${state}-seed-accounts.json`));
} finally {
  closeSync(seedLockHandle);
  rmSync(seedLock, { force: true });
}

const dev = spawn(
  'npx',
  [
    'wrangler',
    'dev',
    '--port',
    port,
    '--inspector-port',
    String(Number(port) + 1000),
    '--persist-to',
    persistPath,
    '--var',
    `PUBLIC_BASE_URL:http://localhost:${port}`,
    '--var',
    `INQUIRY_SERVICE_STATE:${state}`,
    '--var',
    `PHONE_RECEPTION_STATE:${state}`,
    '--var',
    'OPENAI_BASE_URL:http://127.0.0.1:9',
  ],
  { cwd: root, detached: true, stdio: 'inherit' },
);

let cleaning = false;
const cleanup = () => {
  if (cleaning) return;
  cleaning = true;
  try {
    process.kill(-dev.pid, 'SIGTERM');
  } catch {}
  rmSync(persistPath, { recursive: true, force: true });
  setTimeout(() => {
    try {
      process.kill(-dev.pid, 'SIGKILL');
    } catch {}
    rmSync(persistPath, { recursive: true, force: true });
    process.exit(0);
  }, 5_000);
};

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
dev.on('exit', (code, signal) => {
  rmSync(persistPath, { recursive: true, force: true });
  process.exit(signal === null ? (code ?? 0) : 1);
});
