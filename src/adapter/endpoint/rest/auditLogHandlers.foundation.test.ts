import { describe, expect, it } from 'vitest';
import { auditLogHandlers } from './auditLogHandlers';
import { dependencies, FakeSql, getHandler, invokeHandler } from './testing/HandlerHarness';

describe('auditLogHandlers', () => {
  it.each([
    { query: '?limit=0', status: 400 },
    { query: '?offset=-1', status: 400 },
    { query: '?limit=10&offset=2', status: 200 },
  ])('validates and maps audit log query $query', async ({ query, status }) => {
    const sql = new FakeSql(
      [],
      [
        [
          {
            id: 'log-1',
            tenant_id: 'tenant-1',
            actor_user_id: 'user-1',
            actor_name: 'User One',
            action: 'account.update',
            target_type: 'user',
            target_id: 'user-1',
            target_name: 'User One',
            result: 'success',
            occurred_at: '2026-12-30T00:00:00Z',
          },
        ],
      ],
    );
    const response = await invokeHandler(getHandler(auditLogHandlers(dependencies(sql)), 'auditLog.list'), {
      path: `/tenants/tenant-1/audit-logs${query}`,
      route: '/tenants/:tenantId/audit-logs',
    });
    expect(response.status).toBe(status);
    if (status === 200) {
      expect(await response.json()).toEqual({
        auditLogs: [
          {
            id: 'log-1',
            occurredAt: '2026-12-30T00:00:00Z',
            actorUserId: 'user-1',
            actorName: 'User One',
            action: 'account.update',
            targetType: 'user',
            targetId: 'user-1',
            targetName: 'User One',
            result: 'success',
          },
        ],
        limit: 10,
        offset: 2,
      });
      expect(sql.calls[0]?.params).toEqual(['tenant-1', null, null, null, null, null, null, null, null, 10, 2]);
    }
  });
});
