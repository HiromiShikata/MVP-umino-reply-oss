import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const RENDERED_DEPLOY_CONFIG_PATH = 'wrangler.production.jsonc';

export const REQUIRED_DEPLOY_VARIABLES = [
  'WORKER_NAME',
  'PRODUCT_NAME',
  'COMPANY_NAME',
  'COMPANY_LOGO_SVG',
  'COMPANY_SYMBOL_SVG',
  'COMPANY_SYMBOL_REVERSE_SVG',
  'D1_DATABASE_NAME',
  'D1_DATABASE_ID',
  'R2_BUCKET_NAME',
  'PUBLIC_BASE_URL',
  'MAIL_FROM',
  'INQUIRY_SERVICE_STATE',
  'GOOGLE_CLIENT_ID',
] as const;

export const COMPANY_SVG_VARIABLES = ['COMPANY_LOGO_SVG', 'COMPANY_SYMBOL_SVG', 'COMPANY_SYMBOL_REVERSE_SVG'] as const;
export const COMPANY_SVG_MAX_BYTES = 48 * 1024;

export const REQUIRED_DEPLOY_SECRETS = [
  'CLOUDFLARE_API_TOKEN',
  'CLOUDFLARE_ACCOUNT_ID',
  'OPERATOR_ERROR_MAIL_TO',
  'OPENAI_API_KEY',
  'TWILIO_AUTH_TOKEN',
] as const;

export interface BaseWranglerConfig {
  readonly env: {
    readonly production: {
      readonly vars: Record<string, string>;
      readonly send_email: unknown;
      readonly durable_objects: unknown;
    };
  };
  readonly [key: string]: unknown;
}

type Environment = Readonly<Record<string, string | undefined>>;

const present = (environment: Environment, name: string): string | undefined => {
  const value = environment[name]?.trim();
  return value === undefined || value === '' ? undefined : value;
};

export type RenderDeployConfigResult =
  | { readonly ok: true; readonly config: object }
  | { readonly ok: false; readonly missing: readonly string[]; readonly invalid?: readonly string[] };

const hostNameOf = (publicBaseUrl: string): string | undefined => {
  try {
    return new URL(publicBaseUrl).hostname;
  } catch {
    return undefined;
  }
};

export const renderDeployConfig = (base: BaseWranglerConfig, environment: Environment): RenderDeployConfigResult => {
  const missing = [...REQUIRED_DEPLOY_VARIABLES, ...REQUIRED_DEPLOY_SECRETS].filter(
    (name) => present(environment, name) === undefined,
  );
  if (missing.length > 0) return { ok: false, missing };
  const value = (name: (typeof REQUIRED_DEPLOY_VARIABLES)[number]): string => present(environment, name) ?? '';
  const hostName = hostNameOf(value('PUBLIC_BASE_URL'));
  if (hostName === undefined) return { ok: false, missing: [], invalid: ['PUBLIC_BASE_URL'] };
  const oversized = COMPANY_SVG_VARIABLES.filter(
    (name) => Buffer.byteLength(value(name), 'utf8') > COMPANY_SVG_MAX_BYTES,
  );
  if (oversized.length > 0) return { ok: false, missing: [], invalid: oversized };
  const production = {
    name: value('WORKER_NAME'),
    vars: {
      OPENAI_REALTIME_MODEL: base.env.production.vars.OPENAI_REALTIME_MODEL,
      PRODUCT_NAME: value('PRODUCT_NAME'),
      PUBLIC_BASE_URL: value('PUBLIC_BASE_URL'),
      MAIL_FROM: value('MAIL_FROM'),
      INQUIRY_SERVICE_STATE: value('INQUIRY_SERVICE_STATE'),
      GOOGLE_CLIENT_ID: value('GOOGLE_CLIENT_ID'),
    },
    routes: [{ pattern: hostName, custom_domain: true }],
    workers_dev: false,
    send_email: base.env.production.send_email,
    durable_objects: base.env.production.durable_objects,
    r2_buckets: [{ binding: 'RECORDINGS', bucket_name: value('R2_BUCKET_NAME') }],
    d1_databases: [
      {
        binding: 'DB',
        database_name: value('D1_DATABASE_NAME'),
        database_id: value('D1_DATABASE_ID'),
        migrations_dir: 'migrations',
      },
    ],
  };
  return { ok: true, config: { ...base, env: { ...base.env, production } } };
};

const main = (): void => {
  const basePath = resolve(process.cwd(), 'wrangler.jsonc');
  const base = JSON.parse(readFileSync(basePath, 'utf8')) as BaseWranglerConfig;
  const rendered = renderDeployConfig(base, process.env);
  if (!rendered.ok) {
    for (const name of rendered.missing) console.error(`missing value: ${name}`);
    for (const name of rendered.invalid ?? []) console.error(`invalid value: ${name}`);
    console.error('render-deploy-config: nothing was changed because values are missing or invalid.');
    process.exitCode = 1;
    return;
  }
  const outputPath = resolve(process.cwd(), RENDERED_DEPLOY_CONFIG_PATH);
  if (existsSync(outputPath)) console.log(`render-deploy-config: replacing ${RENDERED_DEPLOY_CONFIG_PATH}.`);
  writeFileSync(outputPath, `${JSON.stringify(rendered.config, null, 2)}\n`, { mode: 0o600 });
  console.log(`render-deploy-config: wrote ${RENDERED_DEPLOY_CONFIG_PATH} for this run only.`);
};

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) main();
