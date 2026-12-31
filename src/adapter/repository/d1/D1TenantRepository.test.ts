import { describe, expect, it } from 'vitest';
import type { Tenant } from '../../../domain/entity/tenant/Tenant';
import type { SqlClient, SqlValue } from '../SqlClient';
import { d1TenantRepository } from './D1TenantRepository';

const fakeSql = (rows: unknown[] = [], first: unknown = null) => {
  const calls: { kind: string; sql: string; params: readonly SqlValue[] }[] = [];
  const sql: SqlClient = {
    async all<T>(statement: string, params = []) {
      calls.push({ kind: 'all', sql: statement, params });
      return rows as T[];
    },
    async first<T>(statement: string, params = []) {
      calls.push({ kind: 'first', sql: statement, params });
      return first as T | null;
    },
    async run(statement: string, params = []) {
      calls.push({ kind: 'run', sql: statement, params });
    },
  };
  return { calls, sql };
};

describe('d1TenantRepository', () => {
  it.each([
    {
      name: 'findById',
      invoke: (r: ReturnType<typeof d1TenantRepository>) => r.findById('tenant-1'),
      kind: 'first',
      sql: 'SELECT id, name, status, created_at FROM tenants WHERE id = ?',
      params: ['tenant-1'],
      rows: [],
      first: { id: 'tenant-1', name: 'SampleKobo', status: 'active', created_at: '2026-12-30T00:00:00Z' },
      expected: { id: 'tenant-1', name: 'SampleKobo', status: 'active', createdAt: '2026-12-30T00:00:00Z' },
    },
    {
      name: 'list',
      invoke: (r: ReturnType<typeof d1TenantRepository>) => r.list(),
      kind: 'all',
      sql: 'SELECT id, name, status, created_at FROM tenants ORDER BY created_at, id',
      params: [],
      rows: [{ id: 'tenant-1', name: 'SampleKobo', status: 'suspended', created_at: '2026-12-30T00:00:00Z' }],
      first: null,
      expected: [{ id: 'tenant-1', name: 'SampleKobo', status: 'suspended', createdAt: '2026-12-30T00:00:00Z' }],
    },
  ])('reads and maps $name', async ({ invoke, kind, sql, params, rows, first, expected }) => {
    const fake = fakeSql(rows, first);
    expect(await invoke(d1TenantRepository(fake.sql))).toEqual(expected);
    expect(fake.calls).toEqual([{ kind, sql, params }]);
  });

  it.each([
    {
      name: 'updateStatus',
      invoke: (r: ReturnType<typeof d1TenantRepository>) => r.updateStatus('tenant-1', 'suspended'),
      sql: 'UPDATE tenants SET status = ? WHERE id = ?',
      params: ['suspended', 'tenant-1'],
    },
    {
      name: 'insert',
      invoke: (r: ReturnType<typeof d1TenantRepository>) =>
        r.insert({ id: 'tenant-1', name: 'SampleKobo', status: 'active', createdAt: '2026-12-30T00:00:00Z' } as Tenant),
      sql: 'INSERT INTO tenants (id, name, status, created_at) VALUES (?, ?, ?, ?)',
      params: ['tenant-1', 'SampleKobo', 'active', '2026-12-30T00:00:00Z'],
    },
  ])('writes $name with its parameters', async ({ invoke, sql, params }) => {
    const fake = fakeSql();
    await invoke(d1TenantRepository(fake.sql));
    expect(fake.calls).toEqual([{ kind: 'run', sql, params }]);
  });
});
