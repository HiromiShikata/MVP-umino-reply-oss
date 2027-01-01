import { execFileSync, spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const run = (command, args) => execFileSync(command, args, { cwd: root, stdio: 'inherit' });

run('npx', ['vite', 'build']);
run('npx', ['wrangler', 'd1', 'migrations', 'apply', 'sample-kobo-reply', '--local']);
run('npx', ['tsx', 'scripts/seed-local.ts', '--local']);

const dev = spawn(
  'npx',
  [
    'wrangler',
    'dev',
    '--port',
    '8787',
    '--local-protocol',
    'http',
    '--var',
    'PUBLIC_BASE_URL:http://localhost:8787',
    '--var',
    'INQUIRY_SERVICE_STATE:released',
  ],
  {
    cwd: root,
    stdio: 'inherit',
  },
);
dev.on('exit', (code) => process.exit(code ?? 0));
