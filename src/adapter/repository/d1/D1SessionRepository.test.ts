import { describe, expect, it } from 'vitest';
import type { Session } from '../../../domain/entity/session/Session';
import type { SqlClient, SqlValue } from '../SqlClient';
import { d1SessionRepository } from './D1SessionRepository';

const fakeSql = (first: unknown = null) => {
  const calls: { kind: string; sql: string; params: readonly SqlValue[] }[] = [];
  const sql: SqlClient = {
    async all<T>() {
      return [] as T[];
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

describe('d1SessionRepository', () => {
  it.each([
    {
      name: 'insert',
      invoke: (r: ReturnType<typeof d1SessionRepository>) =>
        r.insert({
          tokenHash: 'hash-1',
          userId: 'user-1',
          expiresAt: '2027-01-01T00:00:00Z',
          createdAt: '2026-12-30T00:00:00Z',
        } as Session),
      expected: [
        {
          kind: 'run',
          sql: 'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
          params: ['hash-1', 'user-1', '2027-01-01T00:00:00Z', '2026-12-30T00:00:00Z'],
        },
      ],
    },
    {
      name: 'deleteByTokenHash',
      invoke: (r: ReturnType<typeof d1SessionRepository>) => r.deleteByTokenHash('hash-1'),
      expected: [{ kind: 'run', sql: 'DELETE FROM sessions WHERE token_hash = ?', params: ['hash-1'] }],
    },
    {
      name: 'deleteByUserId',
      invoke: (r: ReturnType<typeof d1SessionRepository>) => r.deleteByUserId('user-1'),
      expected: [{ kind: 'run', sql: 'DELETE FROM sessions WHERE user_id = ?', params: ['user-1'] }],
    },
    {
      name: 'deleteOthersByUserId',
      invoke: (r: ReturnType<typeof d1SessionRepository>) => r.deleteOthersByUserId('user-1', 'kept-hash'),
      expected: [
        {
          kind: 'run',
          sql: 'DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?',
          params: ['user-1', 'kept-hash'],
        },
      ],
    },
  ])('passes parameters for $name', async ({ invoke, expected }) => {
    const fake = fakeSql();
    await invoke(d1SessionRepository(fake.sql));
    expect(fake.calls).toEqual(expected);
  });

  it.each([
    {
      row: {
        id: 'user-1',
        tenant_id: 'tenant-1',
        role_id: 'role-1',
        role_kind: 'owner',
        email: 'owner@example.test',
        display_name: 'Owner',
        status: 'active',
      },
      expected: {
        id: 'user-1',
        tenantId: 'tenant-1',
        roleId: 'role-1',
        roleKind: 'owner',
        email: 'owner@example.test',
        displayName: 'Owner',
        status: 'active',
      },
    },
    { row: null, expected: null },
  ])('maps an active-user lookup result', async ({ row, expected }) => {
    const fake = fakeSql(row);
    expect(await d1SessionRepository(fake.sql).findActiveUserByTokenHash('hash-1', '2026-12-30T00:00:00Z')).toEqual(
      expected,
    );
    expect(fake.calls).toEqual([
      {
        kind: 'first',
        sql: 'SELECT u.id, u.tenant_id, u.role_id, r.kind AS role_kind, u.email, u.display_name, u.status\n       FROM sessions s\n       JOIN users u ON u.id = s.user_id\n       JOIN roles r ON r.id = u.role_id\n       WHERE s.token_hash = ? AND s.expires_at > ?',
        params: ['hash-1', '2026-12-30T00:00:00Z'],
      },
    ]);
  });
});
