import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { webCryptoRuntime } from '../src/adapter/crypto/WebCryptoRuntime';
import {
  productionAccessSeedStatements,
  productionSeedStatements,
  SAMPLE_KOBO_PRODUCTION_TENANT_ID,
} from '../src/seed/production/sample-kobo-production-seed-statements';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TARGET_FLAG = '--target';
const targetIndex = process.argv.indexOf(TARGET_FLAG);
const target = targetIndex === -1 ? undefined : process.argv[targetIndex + 1];

const argumentValue = (name: string): string | undefined => {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
};

function terminate(status: number): never {
  process.exit(status);
}

if (target === undefined) {
  console.log('seed-production: no --target named, so nothing was done.');
  terminate(0);
}

const superAdminEmail = argumentValue('--superadmin-email');
const ownerEmail = argumentValue('--owner-email');
const webOrigin = argumentValue('--web-origin');
if (
  (target !== 'local' && target !== 'production') ||
  superAdminEmail === undefined ||
  ownerEmail === undefined ||
  webOrigin === undefined
) {
  console.error('seed-production: --target and all seed values are required.');
  terminate(1);
}
const requireSeedValue = (value: string | undefined): string => {
  if (value === undefined) {
    console.error('seed-production: --target and all seed values are required.');
    terminate(1);
  }
  return value;
};
const requiredSuperAdminEmail = requireSeedValue(superAdminEmail);
const requiredOwnerEmail = requireSeedValue(ownerEmail);
const requiredWebOrigin = requireSeedValue(webOrigin);

if (target === 'production') {
  const wranglerConfig = JSON.parse(readFileSync(resolve(root, 'wrangler.jsonc'), 'utf8')) as {
    env?: { production?: { vars?: { INQUIRY_SERVICE_STATE?: string } } };
  };
  if (wranglerConfig.env?.production?.vars?.INQUIRY_SERVICE_STATE !== 'released') {
    console.error('seed-production: INQUIRY_SERVICE_STATE must be released for production seeding.');
    terminate(1);
  }
}

const now = new Date().toISOString();
const statements = [
  ...productionSeedStatements({ tenantId: SAMPLE_KOBO_PRODUCTION_TENANT_ID, now }),
  ...(await productionAccessSeedStatements({
    tenantId: SAMPLE_KOBO_PRODUCTION_TENANT_ID,
    now,
    webOrigin: requiredWebOrigin,
    superAdminEmail: requiredSuperAdminEmail,
    ownerEmail: requiredOwnerEmail,
    runtime: webCryptoRuntime(),
  })),
];
const localDir = resolve(root, '.local');
mkdirSync(localDir, { recursive: true });
const sqlPath = resolve(localDir, `seed-${target}.sql`);
writeFileSync(sqlPath, `${statements.join('\n')}\n`, { mode: 0o600 });
chmodSync(sqlPath, 0o600);
try {
  const persistTo = argumentValue('--persist-to');
  const persistArguments = target === 'local' && persistTo ? ['--persist-to', persistTo] : [];
  const wranglerArguments =
    target === 'local'
      ? ['wrangler', 'd1', 'execute', 'sample-kobo-reply', '--local', ...persistArguments, `--file=${sqlPath}`]
      : ['wrangler', 'd1', 'execute', 'sample-kobo-reply', '--remote', '--env', 'production', `--file=${sqlPath}`];
  execFileSync('npx', wranglerArguments, {
    cwd: root,
    stdio: 'inherit',
  });
  console.log(`seed-production: applied ${statements.length} statements to the ${target} database.`);
} finally {
  unlinkSync(sqlPath);
}
