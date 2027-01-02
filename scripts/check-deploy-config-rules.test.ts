import { describe, expect, it } from 'vitest';
import { productionDeployErrors, type ResolvedDeployConfig } from './check-deploy-config-rules.ts';

const completeConfig = (): ResolvedDeployConfig => ({
  vars: {
    PUBLIC_BASE_URL: 'https://reply.example.com',
    MAIL_FROM: 'noreply@example.com',
    INQUIRY_SERVICE_STATE: 'released',
  },
  send_email: [{ name: 'EMAIL' }],
  durable_objects: { bindings: [{ name: 'INQUIRY_CALL_SESSION' }] },
  r2_buckets: [{ binding: 'RECORDINGS' }],
  d1_databases: [{ binding: 'DB', database_id: '12345678-1234-1234-1234-123456789012' }],
});

const OPERATOR = 'operator@example.com';

describe('productionDeployErrors', () => {
  it('returns no error when every production setting is present', () => {
    expect(productionDeployErrors(completeConfig(), OPERATOR)).toEqual([]);
  });

  it.each([
    {
      name: 'PUBLIC_BASE_URL is absent',
      setting: 'PUBLIC_BASE_URL',
      change: (c: ResolvedDeployConfig) => {
        delete c.vars?.PUBLIC_BASE_URL;
      },
    },
    {
      name: 'PUBLIC_BASE_URL is blank',
      setting: 'PUBLIC_BASE_URL',
      change: (c: ResolvedDeployConfig) => {
        c.vars = { ...c.vars, PUBLIC_BASE_URL: '  ' };
      },
    },
    {
      name: 'PUBLIC_BASE_URL is not HTTPS',
      setting: 'PUBLIC_BASE_URL',
      change: (c: ResolvedDeployConfig) => {
        c.vars = { ...c.vars, PUBLIC_BASE_URL: 'http://reply.example.com' };
      },
    },
    {
      name: 'MAIL_FROM is absent',
      setting: 'MAIL_FROM',
      change: (c: ResolvedDeployConfig) => {
        delete c.vars?.MAIL_FROM;
      },
    },
    {
      name: 'MAIL_FROM is blank',
      setting: 'MAIL_FROM',
      change: (c: ResolvedDeployConfig) => {
        c.vars = { ...c.vars, MAIL_FROM: '' };
      },
    },
    {
      name: 'INQUIRY_SERVICE_STATE is absent',
      setting: 'INQUIRY_SERVICE_STATE',
      change: (c: ResolvedDeployConfig) => {
        delete c.vars?.INQUIRY_SERVICE_STATE;
      },
    },
    {
      name: 'INQUIRY_SERVICE_STATE is blank',
      setting: 'INQUIRY_SERVICE_STATE',
      change: (c: ResolvedDeployConfig) => {
        c.vars = { ...c.vars, INQUIRY_SERVICE_STATE: ' ' };
      },
    },
    {
      name: 'EMAIL binding is absent',
      setting: 'EMAIL',
      change: (c: ResolvedDeployConfig) => {
        c.send_email = [];
      },
    },
    {
      name: 'INQUIRY_CALL_SESSION binding is absent',
      setting: 'INQUIRY_CALL_SESSION',
      change: (c: ResolvedDeployConfig) => {
        c.durable_objects = { bindings: [] };
      },
    },
    {
      name: 'RECORDINGS binding is absent',
      setting: 'RECORDINGS',
      change: (c: ResolvedDeployConfig) => {
        c.r2_buckets = [];
      },
    },
    {
      name: 'DB binding is absent',
      setting: 'DB',
      change: (c: ResolvedDeployConfig) => {
        c.d1_databases = [];
      },
    },
  ])('reports an error when $name', ({ setting, change }) => {
    const config = completeConfig();
    change(config);
    const errors = productionDeployErrors(config, OPERATOR);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.join(' ')).toContain(setting);
  });

  it.each([
    { name: 'absent', operatorErrorMailTo: undefined },
    { name: 'blank', operatorErrorMailTo: '  ' },
  ])('reports an error when OPERATOR_ERROR_MAIL_TO is $name', ({ operatorErrorMailTo }) => {
    const errors = productionDeployErrors(completeConfig(), operatorErrorMailTo);
    expect(errors).toEqual(['OPERATOR_ERROR_MAIL_TO must be set so that operator error mail has a recipient.']);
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
  ])('checks the production DB database_id for $name', ({ d1Databases, shouldFail }) => {
    const config = completeConfig();
    config.d1_databases = d1Databases;
    const errors = productionDeployErrors(config, OPERATOR);
    if (shouldFail) {
      expect(errors).toEqual(['D1 DB binding must have a real database_id.']);
    } else {
      expect(errors).toEqual([]);
    }
  });

  it('names every missing production setting when only a DB is declared', () => {
    const errors = productionDeployErrors(
      { d1_databases: [{ binding: 'DB', database_id: '12345678-1234-1234-1234-123456789012' }] },
      OPERATOR,
    );
    const output = errors.join(' ');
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
  });
});
