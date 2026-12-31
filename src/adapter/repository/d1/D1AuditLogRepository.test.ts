import { describe, expect, it } from 'vitest';
import type { AuditLog } from '../../../domain/entity/audit-log/AuditLog';
import type { SqlClient, SqlValue } from '../SqlClient';
import { d1AuditLogRepository } from './D1AuditLogRepository';

const createSqlClient = (rows: unknown[] = []) => {
  const calls: { kind: string; sql: string; params: readonly SqlValue[] }[] = [];
  const sql: SqlClient = {
    async all<T>(statement: string, params = []) {
      calls.push({ kind: 'all', sql: statement, params });
      return rows as T[];
    },
    async first<T>(statement: string, params = []) {
      calls.push({ kind: 'first', sql: statement, params });
      return null as T | null;
    },
    async run(statement: string, params = []) {
      calls.push({ kind: 'run', sql: statement, params });
    },
  };
  return { calls, sql };
};

describe('d1AuditLogRepository', () => {
  it.each([
    {
      name: 'append',
      run: async (repository: ReturnType<typeof d1AuditLogRepository>) => {
        const log: AuditLog = {
          id: 'log-1',
          tenantId: null,
          actorUserId: 'user-1',
          action: 'user.create',
          targetType: 'user',
          targetId: 'user-2',
          result: 'success',
          occurredAt: '2026-12-30T00:00:00Z',
        };
        await repository.append(log);
      },
      expected: {
        kind: 'run',
        sql: 'INSERT INTO audit_logs (id, tenant_id, actor_user_id, action, target_type, target_id, result, occurred_at)\n       VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        params: ['log-1', null, 'user-1', 'user.create', 'user', 'user-2', 'success', '2026-12-30T00:00:00Z'],
      },
    },
    {
      name: 'listByTenant',
      run: async (repository: ReturnType<typeof d1AuditLogRepository>) =>
        repository.listByTenant(
          'tenant-1',
          { occurredFrom: null, occurredBefore: null, actorUserId: null, action: null },
          10,
          20,
        ),
      expected: {
        kind: 'all',
        params: ['tenant-1', null, null, null, null, null, null, null, null, 10, 20],
      },
    },
  ])('passes concrete SQL for $name', async ({ run, expected }) => {
    const fake = createSqlClient([
      {
        id: 'log-1',
        tenant_id: 'tenant-1',
        actor_user_id: null,
        actor_name: null,
        action: 'login',
        target_type: 'session',
        target_id: null,
        target_name: null,
        result: 'failure',
        occurred_at: '2026-12-29T00:00:00Z',
      },
    ]);
    const result = await run(d1AuditLogRepository(fake.sql));
    if (expected.kind === 'all') {
      expect(fake.calls).toHaveLength(1);
      expect(fake.calls[0]).toMatchObject({ kind: expected.kind, params: expected.params });
    } else {
      expect(fake.calls).toEqual([expected]);
    }
    if (expected.kind === 'all') {
      expect(result).toEqual([
        {
          id: 'log-1',
          tenantId: 'tenant-1',
          actorUserId: null,
          actorName: null,
          action: 'login',
          targetType: 'session',
          targetId: null,
          targetName: null,
          result: 'failure',
          occurredAt: '2026-12-29T00:00:00Z',
        },
      ]);
    }
  });
});
