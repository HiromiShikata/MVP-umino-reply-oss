import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';

const root = new URL('../', import.meta.url).pathname;

afterEach(() => {
  vi.restoreAllMocks();
  vi.doUnmock('node:child_process');
  vi.doUnmock('node:fs');
  vi.doUnmock('../src/adapter/crypto/WebCryptoPasswordHasher');
  vi.resetModules();
});

describe('seed-local', () => {
  it('refuses to run without the local flag', async () => {
    const writes: string[] = [];
    const calls: unknown[][] = [];
    vi.doMock('node:fs', () => ({
      existsSync: () => false,
      mkdirSync: () => undefined,
      readFileSync: () => '',
      writeFileSync: (path: string) => writes.push(path),
    }));
    vi.doMock('node:child_process', () => ({
      execFileSync: (command: string, args: unknown[]) => calls.push([command, ...args]),
    }));
    const exit = vi.spyOn(process, 'exit').mockImplementation((status) => {
      throw { status };
    });
    const errorOutput: string[] = [];
    vi.spyOn(console, 'error').mockImplementation((message: string) => errorOutput.push(message));
    const originalArguments = process.argv;
    process.argv = ['node', 'scripts/seed-local.ts'];
    try {
      vi.resetModules();
      await import('./seed-local');
    } catch (caught) {
      expect(caught).toMatchObject({ status: 1 });
    } finally {
      process.argv = originalArguments;
    }
    expect(exit).toHaveBeenCalledWith(1);
    expect(errorOutput).toContain('seed-local refuses to run without --local.');
    expect(writes).toEqual([]);
    expect(calls).toEqual([]);
  });

  it('writes seed data and invokes wrangler without touching local directories', async () => {
    const writes: string[] = [];
    const calls: unknown[][] = [];
    vi.doMock('node:fs', () => ({
      existsSync: () => false,
      mkdirSync: () => undefined,
      readFileSync: () => '',
      writeFileSync: (path: string) => writes.push(path),
    }));
    vi.doMock('node:child_process', () => ({
      execFileSync: (command: string, args: unknown[]) => {
        calls.push([command, ...args]);
        return Buffer.from('');
      },
    }));
    vi.doMock('../src/adapter/crypto/WebCryptoPasswordHasher', () => ({
      webCryptoPasswordHasher: () => ({ hash: async (password: string) => `hash:${password}` }),
    }));
    const originalArguments = process.argv;
    process.argv = ['node', 'scripts/seed-local.ts', '--local'];
    try {
      vi.resetModules();
      await import('./seed-local');
    } finally {
      process.argv = originalArguments;
    }
    expect(writes.some((path) => path.includes('.local'))).toBe(true);
    expect(calls).toEqual([
      ['npx', 'wrangler', 'd1', 'execute', 'sample-kobo-reply', '--local', expect.stringContaining('.local')],
    ]);
    expect(writes.every((path) => path !== `${root}.wrangler`)).toBe(true);
  });

  it('passes the absolute persist directory to wrangler', async () => {
    const calls: unknown[][] = [];
    const relativePersistDirectory = 'persisted-d1';
    vi.doMock('node:fs', () => ({
      existsSync: () => false,
      mkdirSync: () => undefined,
      readFileSync: () => '',
      writeFileSync: () => undefined,
    }));
    vi.doMock('node:child_process', () => ({
      execFileSync: (command: string, args: unknown[]) => {
        calls.push([command, ...args]);
        return Buffer.from('');
      },
    }));
    vi.doMock('../src/adapter/crypto/WebCryptoPasswordHasher', () => ({
      webCryptoPasswordHasher: () => ({ hash: async (password: string) => `hash:${password}` }),
    }));
    const originalArguments = process.argv;
    process.argv = ['node', 'scripts/seed-local.ts', '--local', '--persist-to', relativePersistDirectory];
    try {
      vi.resetModules();
      await import('./seed-local');
    } finally {
      process.argv = originalArguments;
    }
    expect(calls.at(-1)).toEqual([
      'npx',
      'wrangler',
      'd1',
      'execute',
      'sample-kobo-reply',
      '--local',
      expect.stringContaining('.local'),
      '--persist-to',
      resolve(root, relativePersistDirectory),
    ]);
  });

  it('rejects persist-to without a value before writing or invoking wrangler', async () => {
    const writes: string[] = [];
    const calls: unknown[][] = [];
    vi.doMock('node:fs', () => ({
      existsSync: () => false,
      mkdirSync: () => undefined,
      readFileSync: () => '',
      writeFileSync: (path: string) => writes.push(path),
    }));
    vi.doMock('node:child_process', () => ({
      execFileSync: (command: string, args: unknown[]) => calls.push([command, ...args]),
    }));
    const exit = vi.spyOn(process, 'exit').mockImplementation((status) => {
      throw { status };
    });
    const errorOutput: string[] = [];
    vi.spyOn(console, 'error').mockImplementation((message: string) => errorOutput.push(message));
    const originalArguments = process.argv;
    process.argv = ['node', 'scripts/seed-local.ts', '--local', '--persist-to'];
    try {
      vi.resetModules();
      await import('./seed-local');
    } catch (error) {
      expect(error).toMatchObject({ status: 1 });
    } finally {
      process.argv = originalArguments;
    }
    expect(exit).toHaveBeenCalledWith(1);
    expect(errorOutput).toContain('--persist-to requires a directory.');
    expect(writes).toEqual([]);
    expect(calls).toEqual([]);
  });

  it('updates existing seeded user passwords without changing their other columns', async () => {
    const accounts = {
      superAdmin: { email: 'superadmin@example.com', password: 'super-password' },
      owner: { email: 'owner@example.com', password: 'owner-password' },
      staff: { email: 'staff@example.com', password: 'staff-password' },
    };
    let generatedSql = '';
    const database = new DatabaseSync(':memory:');
    try {
      for (const name of readdirSync(`${root}migrations/`)
        .filter((file) => file.endsWith('.sql'))
        .sort()) {
        database.exec(readFileSync(`${root}migrations/${name}`, 'utf8'));
      }
      database.exec(
        "INSERT INTO tenants (id, name, status, created_at) VALUES ('tenant-sample-kobo', 'Original tenant', 'active', '2026-01-01');" +
          "INSERT INTO roles (id, tenant_id, kind, name) VALUES ('role-superadmin', NULL, 'superAdmin', 'Original superadmin');" +
          "INSERT INTO roles (id, tenant_id, kind, name) VALUES ('role-owner-sample-kobo', 'tenant-sample-kobo', 'owner', 'Original owner');" +
          "INSERT INTO roles (id, tenant_id, kind, name) VALUES ('role-staff-sample-kobo', 'tenant-sample-kobo', 'custom', 'Original staff');" +
          "INSERT INTO users (id, tenant_id, role_id, email, display_name, password_hash, status) VALUES ('user-super-admin', NULL, 'role-superadmin', 'existing-superadmin@example.com', 'Existing superadmin', 'old-super-hash', 'suspended');" +
          "INSERT INTO users (id, tenant_id, role_id, email, display_name, password_hash, status) VALUES ('user-owner', 'tenant-sample-kobo', 'role-owner-sample-kobo', 'existing-owner@example.com', 'Existing owner', 'old-owner-hash', 'suspended');" +
          "INSERT INTO users (id, tenant_id, role_id, email, display_name, password_hash, status) VALUES ('user-staff', 'tenant-sample-kobo', 'role-staff-sample-kobo', 'existing-staff@example.com', 'Existing staff', 'old-staff-hash', 'suspended');",
      );
      vi.doMock('node:fs', () => ({
        existsSync: (path: string) => path.endsWith('seed-accounts.json'),
        mkdirSync: () => undefined,
        readFileSync: (path: string) => (path.endsWith('seed-accounts.json') ? JSON.stringify(accounts) : ''),
        writeFileSync: (path: string, contents: string) => {
          if (path.endsWith('seed.sql')) generatedSql = contents;
        },
      }));
      vi.doMock('node:child_process', () => ({ execFileSync: () => Buffer.from('') }));
      vi.doMock('../src/adapter/crypto/WebCryptoPasswordHasher', () => ({
        webCryptoPasswordHasher: () => ({ hash: async (password: string) => `hash:${password}` }),
      }));
      const originalArguments = process.argv;
      process.argv = ['node', 'scripts/seed-local.ts', '--local'];
      try {
        vi.resetModules();
        await import('./seed-local');
      } finally {
        process.argv = originalArguments;
      }
      database.exec(generatedSql);
      expect(database.prepare('SELECT id, password_hash, display_name, status FROM users ORDER BY id').all()).toEqual([
        { id: 'user-owner', password_hash: 'hash:owner-password', display_name: 'Existing owner', status: 'suspended' },
        { id: 'user-staff', password_hash: 'hash:staff-password', display_name: 'Existing staff', status: 'suspended' },
        {
          id: 'user-super-admin',
          password_hash: 'hash:super-password',
          display_name: 'Existing superadmin',
          status: 'suspended',
        },
      ]);
    } finally {
      database.close();
    }
  });
});
