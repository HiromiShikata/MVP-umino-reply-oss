import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const runSeed = (args: string[], env: NodeJS.ProcessEnv = {}) =>
  spawnSync(process.execPath, ['--import', 'tsx', 'scripts/seed-production.ts', ...args], {
    cwd: join(import.meta.dirname, '..'),
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });

const SAMPLE_DATA_PATH = join(import.meta.dirname, 'data', 'sample-tenant-data.json');
const EMAILS = ['--superadmin-email', 'superadmin@example.test', '--owner-email', 'owner@example.test'];

describe('seed-production', () => {
  it('does nothing when no target is named', () => {
    const result = runSeed([]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('no --target named, so nothing was done.');
  }, 180_000);

  it('refuses production without --tenant-data and names the missing argument', () => {
    const result = runSeed(['--target', 'production', ...EMAILS]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('--tenant-data <path> is required for --target production');
    expect(existsSync(join(import.meta.dirname, '..', '.local', 'seed-production.sql'))).toBe(false);
  }, 180_000);

  it('refuses production without PRODUCT_NAME and names the missing value before writing', () => {
    const result = runSeed(['--target', 'production', '--tenant-data', SAMPLE_DATA_PATH, ...EMAILS], {
      PRODUCT_NAME: '   ',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('PRODUCT_NAME is required for --target production');
    expect(existsSync(join(import.meta.dirname, '..', '.local', 'seed-production.sql'))).toBe(false);
  }, 180_000);

  it('refuses a tenant data file that does not match the format, naming only the fields', () => {
    const directory = mkdtempSync(join(tmpdir(), 'seed-production-test-'));
    try {
      const path = join(directory, 'tenant.json');
      writeFileSync(path, JSON.stringify({ tenant: { slug: 'Not A Slug!', name: 'Example Co' } }));
      const result = runSeed(['--target', 'local', '--tenant-data', path, ...EMAILS]);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('does not match the expected format');
      expect(result.stderr).toContain('tenant.slug');
      expect(result.stderr).not.toContain('Example Co');
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }, 180_000);
});
