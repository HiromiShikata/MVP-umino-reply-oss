import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { unstable_readConfig } from 'wrangler';

const originalArgv = [...process.argv];
const originalExitCode = process.exitCode;

const originalOperatorErrorMailTo = process.env.OPERATOR_ERROR_MAIL_TO;

afterEach(() => {
  process.argv = [...originalArgv];
  process.exitCode = originalExitCode;
  if (originalOperatorErrorMailTo === undefined) delete process.env.OPERATOR_ERROR_MAIL_TO;
  else process.env.OPERATOR_ERROR_MAIL_TO = originalOperatorErrorMailTo;
  vi.restoreAllMocks();
  vi.resetModules();
});

describe('check-deploy-config', () => {
  const productionConfig = (): {
    name: string;
    main: string;
    compatibility_date: string;
    env: {
      production: {
        vars: {
          PUBLIC_BASE_URL?: string;
          MAIL_FROM?: string;
          INQUIRY_SERVICE_STATE?: string;
        };
        send_email: { name: string }[];
        durable_objects: { bindings: { name: string; class_name: string }[] };
        r2_buckets: { binding: string; bucket_name: string }[];
        d1_databases: { binding: string; database_id?: string }[];
      };
    };
  } => ({
    name: 'sample-kobo-reply',
    main: 'src/worker.ts',
    compatibility_date: '2025-09-01',
    env: {
      production: {
        vars: {
          PUBLIC_BASE_URL: 'https://reply.example.com',
          MAIL_FROM: 'noreply@example.com',
          INQUIRY_SERVICE_STATE: 'released',
        },
        send_email: [{ name: 'EMAIL' }],
        durable_objects: { bindings: [{ name: 'INQUIRY_CALL_SESSION', class_name: 'InquiryCallSession' }] },
        r2_buckets: [{ binding: 'RECORDINGS', bucket_name: 'recordings' }],
        d1_databases: [{ binding: 'DB', database_id: '12345678-1234-1234-1234-123456789012' }],
      },
    },
  });

  it.each([
    {
      name: 'PUBLIC_BASE_URL is absent',
      setting: 'PUBLIC_BASE_URL',
      change: (config: ReturnType<typeof productionConfig>) => delete config.env.production.vars.PUBLIC_BASE_URL,
    },
    {
      name: 'PUBLIC_BASE_URL is blank',
      setting: 'PUBLIC_BASE_URL',
      change: (config: ReturnType<typeof productionConfig>) => {
        config.env.production.vars.PUBLIC_BASE_URL = '  ';
      },
    },
    {
      name: 'PUBLIC_BASE_URL is not HTTPS',
      setting: 'PUBLIC_BASE_URL',
      change: (config: ReturnType<typeof productionConfig>) => {
        config.env.production.vars.PUBLIC_BASE_URL = 'http://reply.example.com';
      },
    },
    {
      name: 'MAIL_FROM is absent',
      setting: 'MAIL_FROM',
      change: (config: ReturnType<typeof productionConfig>) => delete config.env.production.vars.MAIL_FROM,
    },
    {
      name: 'MAIL_FROM is blank',
      setting: 'MAIL_FROM',
      change: (config: ReturnType<typeof productionConfig>) => {
        config.env.production.vars.MAIL_FROM = '  ';
      },
    },
    {
      name: 'INQUIRY_SERVICE_STATE is absent',
      setting: 'INQUIRY_SERVICE_STATE',
      change: (config: ReturnType<typeof productionConfig>) => delete config.env.production.vars.INQUIRY_SERVICE_STATE,
    },
    {
      name: 'INQUIRY_SERVICE_STATE is blank',
      setting: 'INQUIRY_SERVICE_STATE',
      change: (config: ReturnType<typeof productionConfig>) => {
        config.env.production.vars.INQUIRY_SERVICE_STATE = '  ';
      },
    },
    {
      name: 'EMAIL binding is absent',
      setting: 'EMAIL',
      change: (config: ReturnType<typeof productionConfig>) => {
        config.env.production.send_email = [];
      },
    },
    {
      name: 'INQUIRY_CALL_SESSION binding is absent',
      setting: 'INQUIRY_CALL_SESSION',
      change: (config: ReturnType<typeof productionConfig>) => {
        config.env.production.durable_objects.bindings = [];
      },
    },
    {
      name: 'RECORDINGS binding is absent',
      setting: 'RECORDINGS',
      change: (config: ReturnType<typeof productionConfig>) => {
        config.env.production.r2_buckets = [];
      },
    },
    {
      name: 'DB binding is absent',
      setting: 'DB',
      change: (config: ReturnType<typeof productionConfig>) => {
        config.env.production.d1_databases = [];
      },
    },
    {
      name: 'OPERATOR_ERROR_MAIL_TO is absent',
      setting: 'OPERATOR_ERROR_MAIL_TO',
      change: (_config: ReturnType<typeof productionConfig>) => undefined,
      operatorErrorMailTo: undefined,
    },
    {
      name: 'OPERATOR_ERROR_MAIL_TO is blank',
      setting: 'OPERATOR_ERROR_MAIL_TO',
      change: (_config: ReturnType<typeof productionConfig>) => undefined,
      operatorErrorMailTo: '  ',
    },
  ])('fails when the production setting is $name', async ({ setting, change, operatorErrorMailTo }) => {
    const directory = mkdtempSync(join(tmpdir(), 'check-deploy-config-'));
    const configPath = join(directory, 'wrangler.jsonc');
    const config = productionConfig();
    change(config);
    writeFileSync(configPath, JSON.stringify(config));
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    if (setting === 'OPERATOR_ERROR_MAIL_TO' && operatorErrorMailTo === undefined) {
      delete process.env.OPERATOR_ERROR_MAIL_TO;
    } else {
      process.env.OPERATOR_ERROR_MAIL_TO = operatorErrorMailTo ?? 'operator@example.com';
    }
    process.argv = ['node', 'scripts/check-deploy-config.ts', configPath];
    process.exitCode = undefined;

    try {
      await import('./check-deploy-config.ts');
      expect(process.exitCode).toBe(1);
      expect(error.mock.calls.flat().join(' ')).toContain(setting);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('passes when every production setting is present', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'check-deploy-config-'));
    const configPath = join(directory, 'wrangler.jsonc');
    writeFileSync(configPath, JSON.stringify(productionConfig()));
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    process.env.OPERATOR_ERROR_MAIL_TO = 'operator@example.com';
    process.argv = ['node', 'scripts/check-deploy-config.ts', configPath];
    process.exitCode = undefined;

    try {
      await import('./check-deploy-config.ts');
      expect(process.exitCode).toBeUndefined();
      expect(error).not.toHaveBeenCalled();
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('fails and names every missing production setting when only a real DB is declared', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'check-deploy-config-'));
    const configPath = join(directory, 'wrangler.jsonc');
    writeFileSync(
      configPath,
      JSON.stringify({
        name: 'sample-kobo-reply',
        main: 'src/worker.ts',
        compatibility_date: '2025-09-01',
        env: { production: { d1_databases: [{ binding: 'DB', database_id: '12345678-1234-1234-1234-123456789012' }] } },
      }),
    );
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    process.env.OPERATOR_ERROR_MAIL_TO = 'operator@example.com';
    process.argv = ['node', 'scripts/check-deploy-config.ts', configPath];
    process.exitCode = undefined;

    try {
      await import('./check-deploy-config.ts');
      expect(process.exitCode).toBe(1);
      const output = error.mock.calls.flat().join(' ');
      for (const setting of [
        'PUBLIC_BASE_URL',
        'MAIL_FROM',
        'INQUIRY_SERVICE_STATE',
        'EMAIL',
        'INQUIRY_CALL_SESSION',
        'RECORDINGS',
      ]) {
        expect(output).toContain(setting);
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('leaves the production origin and sender to the deployment run', () => {
    const config = unstable_readConfig({ config: 'wrangler.jsonc', env: 'production' });
    expect(config.vars?.PUBLIC_BASE_URL).toBeUndefined();
    expect(config.vars?.MAIL_FROM).toBeUndefined();
  });

  it.each([
    { name: 'no DB binding', d1Databases: undefined, shouldFail: true },
    { name: 'missing database_id', d1Databases: [{ binding: 'DB' }], shouldFail: true },
    { name: 'empty database_id', d1Databases: [{ binding: 'DB', database_id: '' }], shouldFail: true },
    {
      name: 'all-zero database_id',
      d1Databases: [{ binding: 'DB', database_id: '00000000-0000-0000-0000-000000000000' }],
      shouldFail: true,
    },
    {
      name: 'real database_id',
      d1Databases: [{ binding: 'DB', database_id: '12345678-1234-1234-1234-123456789012' }],
      shouldFail: false,
    },
  ])('checks the production DB database_id for $name', async ({ d1Databases, shouldFail }) => {
    const directory = mkdtempSync(join(tmpdir(), 'check-deploy-config-'));
    const configPath = join(directory, 'wrangler.jsonc');
    const config = productionConfig();
    config.env.production.d1_databases = d1Databases ?? [];
    writeFileSync(configPath, JSON.stringify(config));
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    process.env.OPERATOR_ERROR_MAIL_TO = 'operator@example.test';
    process.argv = ['node', 'scripts/check-deploy-config.ts', configPath];
    process.exitCode = undefined;

    try {
      await import('./check-deploy-config.ts');
      if (shouldFail) {
        expect(process.exitCode).toBe(1);
        expect(error.mock.calls.flat().join(' ')).toContain('database_id');
      } else {
        expect(process.exitCode).toBeUndefined();
        expect(error).not.toHaveBeenCalled();
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it.each([
    { name: 'unset', value: undefined, shouldFail: true },
    { name: 'blank', value: '   ', shouldFail: true },
    { name: 'set', value: 'operator@example.test', shouldFail: false },
  ])('checks OPERATOR_ERROR_MAIL_TO when it is $name', async ({ value, shouldFail }) => {
    const directory = mkdtempSync(join(tmpdir(), 'check-deploy-config-'));
    const configPath = join(directory, 'wrangler.jsonc');
    writeFileSync(configPath, JSON.stringify(productionConfig()));
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    if (value === undefined) delete process.env.OPERATOR_ERROR_MAIL_TO;
    else process.env.OPERATOR_ERROR_MAIL_TO = value;
    process.argv = ['node', 'scripts/check-deploy-config.ts', configPath];
    process.exitCode = undefined;
    try {
      await import('./check-deploy-config.ts');
      if (shouldFail) {
        expect(process.exitCode).toBe(1);
        expect(error.mock.calls.flat().join(' ')).toContain('OPERATOR_ERROR_MAIL_TO');
      } else {
        expect(process.exitCode).toBeUndefined();
        expect(error).not.toHaveBeenCalled();
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
