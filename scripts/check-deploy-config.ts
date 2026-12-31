import { unstable_readConfig } from 'wrangler';

const configPath = process.argv[2] ?? 'wrangler.jsonc';
const config = unstable_readConfig({ config: configPath, env: 'production' });
const errors: string[] = [];
const vars = config.vars ?? {};
const requiredVariable = (name: string): string | undefined => {
  const value = vars[name];
  if (typeof value !== 'string' || !value.trim()) {
    errors.push(`${name} must be set in the production environment.`);
    return undefined;
  }
  return value.trim();
};

const publicBaseUrl = requiredVariable('PUBLIC_BASE_URL');
if (publicBaseUrl) {
  try {
    if (new URL(publicBaseUrl).protocol !== 'https:') throw new Error();
  } catch {
    errors.push('PUBLIC_BASE_URL must be a valid HTTPS URL.');
  }
}
requiredVariable('MAIL_FROM');
requiredVariable('INQUIRY_SERVICE_STATE');

if (!config.send_email?.some(({ name }) => name === 'EMAIL')) {
  errors.push('send_email EMAIL binding must be configured.');
}
if (!config.durable_objects?.bindings?.some(({ name }) => name === 'INQUIRY_CALL_SESSION')) {
  errors.push('durable object binding INQUIRY_CALL_SESSION must be configured.');
}
if (!config.r2_buckets?.some(({ binding }) => binding === 'RECORDINGS')) {
  errors.push('r2 binding RECORDINGS must be configured.');
}

const database = config.d1_databases?.find(({ binding }) => binding === 'DB');
const databaseId = database?.database_id?.trim();

if (!databaseId || databaseId === '00000000-0000-0000-0000-000000000000') {
  errors.push('D1 DB binding must have a real database_id.');
}

if (!process.env.OPERATOR_ERROR_MAIL_TO?.trim()) {
  errors.push('OPERATOR_ERROR_MAIL_TO must be set so that operator error mail has a recipient.');
}

if (errors.length > 0) {
  for (const error of errors) console.error(error);
  process.exitCode = 1;
}
