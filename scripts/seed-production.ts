import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unstable_readConfig } from 'wrangler';
import { webCryptoRuntime } from '../src/adapter/crypto/WebCryptoRuntime';
import { productNameOf } from '../src/domain/policy/ProductName';
import { TenantDataSchema } from '../src/seed/production/TenantData';
import { tenantDataSeedStatements } from '../src/seed/production/TenantDataSeedStatements';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SAMPLE_TENANT_DATA_PATH = resolve(root, 'scripts/data/sample-tenant-data.json');
const RENDERED_CONFIG = 'wrangler.production.jsonc';

const argumentValue = (name: string): string | undefined => {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
};

function fail(message: string): never {
  console.error(`seed-production: ${message}`);
  process.exit(1);
}

const target = argumentValue('--target');
if (target === undefined) {
  console.log('seed-production: no --target named, so nothing was done.');
  process.exit(0);
}
if (target !== 'local' && target !== 'production') fail('--target must be local or production.');

const superAdminEmail = argumentValue('--superadmin-email');
const ownerEmail = argumentValue('--owner-email');
if (superAdminEmail === undefined || ownerEmail === undefined) {
  fail('--superadmin-email and --owner-email are required.');
}
const requiredSuperAdminEmail: string = superAdminEmail;
const requiredOwnerEmail: string = ownerEmail;

const tenantDataArgument = argumentValue('--tenant-data');
if (tenantDataArgument === undefined && target === 'production') {
  fail('--tenant-data <path> is required for --target production; nothing was written.');
}
if (target === 'production' && (process.env.PRODUCT_NAME ?? '').trim() === '') {
  fail(
    'PRODUCT_NAME is required for --target production, because the bot name is written from it; nothing was written.',
  );
}
const tenantDataPath = tenantDataArgument === undefined ? SAMPLE_TENANT_DATA_PATH : resolve(tenantDataArgument);
const parsedTenantData = TenantDataSchema.safeParse(JSON.parse(readFileSync(tenantDataPath, 'utf8')));
if (!parsedTenantData.success) {
  const paths = parsedTenantData.error.issues.map((issue) => issue.path.join('.')).join(', ');
  fail(`the tenant data file does not match the expected format (fields: ${paths}).`);
}
const tenantData = parsedTenantData.data;

const configPath = target === 'production' ? resolve(root, RENDERED_CONFIG) : resolve(root, 'wrangler.jsonc');
const configEnvironment = target === 'production' ? 'production' : undefined;
function readConfigOrFail(): ReturnType<typeof unstable_readConfig> {
  try {
    return unstable_readConfig({ config: configPath, env: configEnvironment });
  } catch {
    return fail(`${target === 'production' ? RENDERED_CONFIG : 'wrangler.jsonc'} could not be read; render it first.`);
  }
}
const config = readConfigOrFail();
if (target === 'production' && config.vars?.INQUIRY_SERVICE_STATE !== 'released') {
  fail('INQUIRY_SERVICE_STATE must be released for production seeding.');
}
const databaseName = config.d1_databases?.find(({ binding }) => binding === 'DB')?.database_name;
if (databaseName === undefined) fail('the DB binding has no database_name in the configuration.');

const now = new Date().toISOString();
const statements = tenantDataSeedStatements({
  data: tenantData,
  productName: productNameOf(process.env.PRODUCT_NAME),
  now,
  superAdminEmail: requiredSuperAdminEmail,
  ownerEmail: requiredOwnerEmail,
  runtime: webCryptoRuntime(),
});

const localDir = resolve(root, '.local');
mkdirSync(localDir, { recursive: true });
const sqlPath = resolve(localDir, `seed-${target}.sql`);
writeFileSync(sqlPath, `${statements.join('\n')}\n`, { mode: 0o600 });
chmodSync(sqlPath, 0o600);
try {
  const persistTo = argumentValue('--persist-to');
  const targetArguments =
    target === 'local'
      ? ['--local', ...(persistTo ? ['--persist-to', persistTo] : [])]
      : ['--remote', '--env', 'production', '--config', RENDERED_CONFIG];
  execFileSync('npx', ['wrangler', 'd1', 'execute', databaseName, ...targetArguments, `--file=${sqlPath}`], {
    cwd: root,
    stdio: 'inherit',
  });
  console.log(`seed-production: applied ${statements.length} statements to the ${target} database.`);
} finally {
  unlinkSync(sqlPath);
}
