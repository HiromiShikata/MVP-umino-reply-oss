import { describe, expect, it } from 'vitest';
import type { Role } from '../../../domain/entity/role/Role';
import type { SqlClient, SqlValue } from '../SqlClient';
import { d1RoleRepository } from './D1RoleRepository';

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

describe('d1RoleRepository', () => {
  it.each([
    {
      name: 'findById',
      invoke: (r: ReturnType<typeof d1RoleRepository>) => r.findById('role-1'),
      kind: 'first',
      sql: 'SELECT id, tenant_id, kind, name FROM roles WHERE id = ?',
      params: ['role-1'],
      rows: [],
      first: { id: 'role-1', tenant_id: null, kind: 'superAdmin', name: 'SuperAdmin' },
      expected: { id: 'role-1', tenantId: null, kind: 'superAdmin', name: 'SuperAdmin' },
    },
    {
      name: 'findByTenantAndName',
      invoke: (r: ReturnType<typeof d1RoleRepository>) => r.findByTenantAndName('tenant-1', 'Owner'),
      kind: 'first',
      sql: 'SELECT id, tenant_id, kind, name FROM roles WHERE tenant_id = ? AND name = ?',
      params: ['tenant-1', 'Owner'],
      rows: [],
      first: null,
      expected: null,
    },
    {
      name: 'listByTenant',
      invoke: (r: ReturnType<typeof d1RoleRepository>) => r.listByTenant('tenant-1'),
      kind: 'all',
      sql: 'SELECT id, tenant_id, kind, name FROM roles WHERE tenant_id = ? ORDER BY kind, name',
      params: ['tenant-1'],
      rows: [{ id: 'role-1', tenant_id: 'tenant-1', kind: 'owner', name: 'Owner' }],
      first: null,
      expected: [{ id: 'role-1', tenantId: 'tenant-1', kind: 'owner', name: 'Owner' }],
    },
    {
      name: 'listPermissions',
      invoke: (r: ReturnType<typeof d1RoleRepository>) => r.listPermissions('role-1'),
      kind: 'all',
      sql: 'SELECT permission FROM role_permissions WHERE role_id = ? ORDER BY permission',
      params: ['role-1'],
      rows: [{ permission: 'AuditLogViewing' }, { permission: 'not-a-permission' }],
      first: null,
      expected: ['AuditLogViewing'],
    },
  ])('reads $name with its mapping', async ({ invoke, kind, sql, params, rows, first, expected }) => {
    const fake = fakeSql(rows, first);
    expect(await invoke(d1RoleRepository(fake.sql))).toEqual(expected);
    expect(fake.calls).toEqual([{ kind, sql, params }]);
  });

  it('inserts a role and each permission in order', async () => {
    const fake = fakeSql();
    const role: Role = { id: 'role-1', tenantId: 'tenant-1', kind: 'custom', name: 'Responder' };
    await d1RoleRepository(fake.sql).insert(role, ['InquiryHandling', 'AuditLogViewing']);
    expect(fake.calls).toEqual([
      {
        kind: 'run',
        sql: 'INSERT INTO roles (id, tenant_id, kind, name) VALUES (?, ?, ?, ?)',
        params: ['role-1', 'tenant-1', 'custom', 'Responder'],
      },
      {
        kind: 'run',
        sql: 'INSERT INTO role_permissions (role_id, permission) VALUES (?, ?)',
        params: ['role-1', 'InquiryHandling'],
      },
      {
        kind: 'run',
        sql: 'INSERT INTO role_permissions (role_id, permission) VALUES (?, ?)',
        params: ['role-1', 'AuditLogViewing'],
      },
    ]);
  });
});
