import { describe, expect, it } from 'vitest';
import type { User } from '../../../domain/entity/user/User';
import type { SqlClient, SqlValue } from '../SqlClient';
import { d1UserRepository } from './D1UserRepository';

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

const row = {
  id: 'user-1',
  tenant_id: 'tenant-1',
  role_id: 'role-1',
  role_kind: 'owner',
  email: 'owner@example.test',
  display_name: 'Owner',
  status: 'active',
  password_hash: 'hash',
};
const user = {
  id: 'user-1',
  tenantId: 'tenant-1',
  roleId: 'role-1',
  roleKind: 'owner',
  email: 'owner@example.test',
  displayName: 'Owner',
  status: 'active',
};

describe('d1UserRepository', () => {
  it.each([
    {
      name: 'findById',
      invoke: (r: ReturnType<typeof d1UserRepository>) => r.findById('user-1'),
      sql: 'SELECT u.id, u.tenant_id, u.role_id, r.kind AS role_kind, u.email, u.display_name, u.status, u.password_hash FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?',
      params: ['user-1'],
      expected: user,
    },
    {
      name: 'findCredentialByEmail',
      invoke: (r: ReturnType<typeof d1UserRepository>) => r.findCredentialByEmail('owner@example.test'),
      sql: 'SELECT u.id, u.tenant_id, u.role_id, r.kind AS role_kind, u.email, u.display_name, u.status, u.password_hash FROM users u JOIN roles r ON r.id = u.role_id WHERE u.email = ?',
      params: ['owner@example.test'],
      expected: { user, passwordHash: 'hash' },
    },
    {
      name: 'listByTenant',
      invoke: (r: ReturnType<typeof d1UserRepository>) => r.listByTenant('tenant-1'),
      sql: 'SELECT u.id, u.tenant_id, u.role_id, r.kind AS role_kind, u.email, u.display_name, u.status, u.password_hash FROM users u JOIN roles r ON r.id = u.role_id WHERE u.tenant_id = ? ORDER BY u.email',
      params: ['tenant-1'],
      expected: [user],
    },
  ])('reads and maps $name', async ({ invoke, sql, params, expected }) => {
    const fake = fakeSql([row], row);
    expect(await invoke(d1UserRepository(fake.sql))).toEqual(expected);
    expect(fake.calls).toEqual([{ kind: Array.isArray(expected) ? 'all' : 'first', sql, params }]);
  });

  it.each([
    {
      name: 'insert',
      invoke: (r: ReturnType<typeof d1UserRepository>) => r.insert(user as User, 'hash'),
      sql: 'INSERT INTO users (id, tenant_id, role_id, email, display_name, password_hash, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
      params: ['user-1', 'tenant-1', 'role-1', 'owner@example.test', 'Owner', 'hash', 'active'],
    },
    {
      name: 'updateProfile',
      invoke: (r: ReturnType<typeof d1UserRepository>) => r.updateProfile('user-1', 'New Owner', 'new@example.test'),
      sql: 'UPDATE users SET display_name = ?, email = ? WHERE id = ?',
      params: ['New Owner', 'new@example.test', 'user-1'],
    },
    {
      name: 'updatePasswordHash',
      invoke: (r: ReturnType<typeof d1UserRepository>) => r.updatePasswordHash('user-1', 'new-hash'),
      sql: 'UPDATE users SET password_hash = ? WHERE id = ?',
      params: ['new-hash', 'user-1'],
    },
  ])('writes $name with its parameters', async ({ invoke, sql, params }) => {
    const fake = fakeSql();
    await invoke(d1UserRepository(fake.sql));
    expect(fake.calls).toEqual([{ kind: 'run', sql, params }]);
  });
});
