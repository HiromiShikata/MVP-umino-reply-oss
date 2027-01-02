import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  type BaseWranglerConfig,
  RENDERED_DEPLOY_CONFIG_PATH,
  REQUIRED_DEPLOY_SECRETS,
  REQUIRED_DEPLOY_VARIABLES,
  renderDeployConfig,
} from './render-deploy-config';

const SCRIPT_PATH = resolve(import.meta.dirname, 'render-deploy-config.ts');
const REPOSITORY_ROOT = resolve(import.meta.dirname, '..');
const TSX_COMMAND = resolve(REPOSITORY_ROOT, 'node_modules/tsx/dist/cli.mjs');

const base: BaseWranglerConfig = {
  name: 'sample-kobo-reply',
  env: {
    production: {
      vars: { OPENAI_REALTIME_MODEL: 'gpt-realtime-2.1' },
      send_email: [{ name: 'EMAIL' }],
      durable_objects: { bindings: [{ name: 'INQUIRY_CALL_SESSION', class_name: 'InquiryCallSession' }] },
    },
  },
};

const completeEnvironment = (): Record<string, string> => ({
  WORKER_NAME: 'example-reply',
  PRODUCT_NAME: 'Example Reply',
  COMPANY_NAME: 'Example Co.',
  COMPANY_LOGO_SVG: '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
  COMPANY_SYMBOL_SVG: '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
  COMPANY_SYMBOL_REVERSE_SVG: '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
  D1_DATABASE_NAME: 'example-reply',
  D1_DATABASE_ID: '12345678-1234-1234-1234-123456789012',
  R2_BUCKET_NAME: 'example-reply-recordings',
  PUBLIC_BASE_URL: 'https://reply.example.test',
  MAIL_FROM: 'noreply@example.test',
  INQUIRY_SERVICE_STATE: 'released',
  GOOGLE_CLIENT_ID: 'google-client-example.apps.example.test',
  CLOUDFLARE_API_TOKEN: 'token-value',
  CLOUDFLARE_ACCOUNT_ID: 'account-value',
  OPERATOR_ERROR_MAIL_TO: 'operator@example.test',
  OPENAI_API_KEY: 'key-value',
  TWILIO_AUTH_TOKEN: 'twilio-value',
});

describe('renderDeployConfig', () => {
  it('writes the production names, origin, sender, database, bucket and state from the values', () => {
    const result = renderDeployConfig(base, { ...completeEnvironment(), PRODUCT_NAME: 'Example Reply' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const production = (result.config as { env: { production: Record<string, unknown> } }).env.production;
    expect(production).toMatchObject({
      name: 'example-reply',
      vars: {
        OPENAI_REALTIME_MODEL: 'gpt-realtime-2.1',
        PUBLIC_BASE_URL: 'https://reply.example.test',
        MAIL_FROM: 'noreply@example.test',
        INQUIRY_SERVICE_STATE: 'released',
        PRODUCT_NAME: 'Example Reply',
      },
      r2_buckets: [{ binding: 'RECORDINGS', bucket_name: 'example-reply-recordings' }],
      d1_databases: [
        {
          binding: 'DB',
          database_name: 'example-reply',
          database_id: '12345678-1234-1234-1234-123456789012',
          migrations_dir: 'migrations',
        },
      ],
    });
  });

  it('writes the Google client identifier from the value so that Google sign-in is configured', () => {
    const result = renderDeployConfig(base, completeEnvironment());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const vars = (result.config as { env: { production: { vars: Record<string, string> } } }).env.production.vars;
    expect(vars).toHaveProperty('PRODUCT_NAME', 'Example Reply');
    expect(vars).toHaveProperty('GOOGLE_CLIENT_ID', 'google-client-example.apps.example.test');
  });

  it.each([...REQUIRED_DEPLOY_VARIABLES, ...REQUIRED_DEPLOY_SECRETS])(
    'changes nothing and names %s when it is missing or blank',
    (name) => {
      for (const value of [undefined, '   ']) {
        const environment = { ...completeEnvironment(), [name]: value };
        const result = renderDeployConfig(base, environment);
        expect(result).toEqual({ ok: false, missing: [name] });
      }
    },
  );

  it('stops before any change when the company name or the company logo is missing', () => {
    const environment = { ...completeEnvironment(), COMPANY_NAME: '', COMPANY_LOGO_SVG: undefined };
    const result = renderDeployConfig(base, environment);
    expect(result).toEqual({ ok: false, missing: ['COMPANY_NAME', 'COMPANY_LOGO_SVG'] });
  });

  it('stops before any change when either company symbol is missing, so the sample symbols never reach production', () => {
    const withoutSymbol = { ...completeEnvironment(), COMPANY_SYMBOL_SVG: undefined };
    expect(renderDeployConfig(base, withoutSymbol)).toEqual({ ok: false, missing: ['COMPANY_SYMBOL_SVG'] });
    const withoutReverse = { ...completeEnvironment(), COMPANY_SYMBOL_REVERSE_SVG: ' ' };
    expect(renderDeployConfig(base, withoutReverse)).toEqual({ ok: false, missing: ['COMPANY_SYMBOL_REVERSE_SVG'] });
  });

  it('stops before any change when a company symbol is larger than 48 KB', () => {
    const oversized = `<svg xmlns="http://www.w3.org/2000/svg">${'a'.repeat(48 * 1024)}</svg>`;
    const result = renderDeployConfig(base, { ...completeEnvironment(), COMPANY_SYMBOL_REVERSE_SVG: oversized });
    expect(result).toEqual({ ok: false, missing: [], invalid: ['COMPANY_SYMBOL_REVERSE_SVG'] });
  });

  describe.each(['COMPANY_LOGO_SVG', 'COMPANY_SYMBOL_SVG', 'COMPANY_SYMBOL_REVERSE_SVG'] as const)(
    'company SVG size cap for %s',
    (name) => {
      const cap = 48 * 1024;
      // Builds an SVG whose UTF-8 byte length is exactly `bytes`; 'あ' is 3 bytes, so multi-byte text is counted.
      const svgWithUtf8Bytes = (bytes: number): string =>
        `<svg>${'あ'.repeat(Math.floor((bytes - 11) / 3))}${'a'.repeat((bytes - 11) % 3)}</svg>`;

      it('builds the fixtures at the exact UTF-8 byte sizes', () => {
        expect(Buffer.byteLength(svgWithUtf8Bytes(cap - 1), 'utf8')).toBe(cap - 1);
        expect(Buffer.byteLength(svgWithUtf8Bytes(cap), 'utf8')).toBe(cap);
        expect(Buffer.byteLength(svgWithUtf8Bytes(cap + 1), 'utf8')).toBe(cap + 1);
      });

      it('accepts a value just below 48 KB and exactly 48 KB', () => {
        for (const bytes of [cap - 1, cap]) {
          const result = renderDeployConfig(base, { ...completeEnvironment(), [name]: svgWithUtf8Bytes(bytes) });
          expect(result.ok).toBe(true);
        }
      });

      it('stops before any change when a value is one byte above 48 KB', () => {
        const result = renderDeployConfig(base, { ...completeEnvironment(), [name]: svgWithUtf8Bytes(cap + 1) });
        expect(result).toEqual({ ok: false, missing: [], invalid: [name] });
      });
    },
  );

  it('never puts a value into the report of missing names', () => {
    const environment = { ...completeEnvironment(), OPENAI_API_KEY: undefined, PUBLIC_BASE_URL: '' };
    const result = renderDeployConfig(base, environment);
    expect(result).toEqual({ ok: false, missing: ['PUBLIC_BASE_URL', 'OPENAI_API_KEY'] });
    expect(JSON.stringify(result)).not.toContain('reply.example.test');
  });

  it('routes the Worker to the host name of the origin as a Custom Domain and turns the workers.dev URL off', () => {
    const cases: ReadonlyArray<readonly [origin: string, hostName: string]> = [
      ['https://reply.example.test', 'reply.example.test'],
      ['https://reply.example.test/', 'reply.example.test'],
      ['https://Reply.Example.Test/inquiry', 'reply.example.test'],
    ];
    for (const [origin, hostName] of cases) {
      const result = renderDeployConfig(base, { ...completeEnvironment(), PUBLIC_BASE_URL: origin });
      expect(result.ok, origin).toBe(true);
      if (!result.ok) continue;
      const production = (result.config as { env: { production: Record<string, unknown> } }).env.production;
      expect(production, origin).toMatchObject({
        routes: [{ pattern: hostName, custom_domain: true }],
        workers_dev: false,
      });
    }
  });

  it('stops before any change when PUBLIC_BASE_URL is not a URL, and names only the variable', () => {
    const result = renderDeployConfig(base, { ...completeEnvironment(), PUBLIC_BASE_URL: 'reply.example.test' });
    expect(result).toEqual({ ok: false, missing: [], invalid: ['PUBLIC_BASE_URL'] });
  });
});

const runRenderScript = (directory: string, environment: Record<string, string>) => {
  const env: Record<string, string> = { ...process.env } as Record<string, string>;
  for (const name of [...REQUIRED_DEPLOY_VARIABLES, ...REQUIRED_DEPLOY_SECRETS, 'PRODUCT_NAME', 'GOOGLE_CLIENT_ID']) {
    delete env[name];
  }
  return spawnSync(process.execPath, [TSX_COMMAND, SCRIPT_PATH], {
    cwd: directory,
    encoding: 'utf8',
    env: { ...env, ...environment },
  });
};

const withBaseConfig = (run: (directory: string) => void): void => {
  const directory = mkdtempSync(join(tmpdir(), 'render-deploy-config-test-'));
  try {
    copyFileSync(join(REPOSITORY_ROOT, 'wrangler.jsonc'), join(directory, 'wrangler.jsonc'));
    run(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
};

describe('render-deploy-config script', () => {
  it.each([...REQUIRED_DEPLOY_VARIABLES, ...REQUIRED_DEPLOY_SECRETS])(
    'stops without writing the configuration when %s is not set',
    (name) => {
      withBaseConfig((directory) => {
        const environment = { ...completeEnvironment() };
        delete (environment as Record<string, string | undefined>)[name];
        const result = runRenderScript(directory, environment);
        expect(result.status).toBe(1);
        expect(result.stderr).toContain(`missing value: ${name}`);
        expect(result.stderr).toContain('nothing was changed');
        expect(existsSync(join(directory, RENDERED_DEPLOY_CONFIG_PATH))).toBe(false);
      });
    },
    180_000,
  );

  it('writes the rendered configuration without the secret values when every value is set', () => {
    withBaseConfig((directory) => {
      const result = runRenderScript(directory, { ...completeEnvironment(), PRODUCT_NAME: 'Example Reply' });
      expect(result.status).toBe(0);
      const written = readFileSync(join(directory, RENDERED_DEPLOY_CONFIG_PATH), 'utf8');
      expect(JSON.parse(written)).toMatchObject({
        env: { production: { vars: { PRODUCT_NAME: 'Example Reply', PUBLIC_BASE_URL: 'https://reply.example.test' } } },
      });
      for (const secret of ['token-value', 'account-value', 'key-value', 'twilio-value', 'operator@example.test']) {
        expect(written).not.toContain(secret);
      }
    });
  }, 180_000);
});
