import { describe, expect, it } from 'vitest';
import { tenantHandlers } from './tenantHandlers';
import { dependencies, FakeSql, getHandler, invokeHandler, session } from './testing/HandlerHarness';

describe('tenantHandlers', () => {
  it('lists tenant summaries', async () => {
    const sql = new FakeSql(
      [],
      [[{ id: 'tenant-1', name: 'SAMPLE_KOBO', status: 'active', created_at: '2026-01-01' }]],
    );
    const response = await invokeHandler(getHandler(tenantHandlers(dependencies(sql)), 'admin.tenant.list'));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      tenants: [
        {
          id: 'tenant-1',
          name: 'SAMPLE_KOBO',
          status: 'active',
          createdAt: '2026-01-01',
          usage: { users: 0, inquiries: 0, calls: 0 },
        },
      ],
    });
  });

  it.each([
    { body: { status: 'suspended' }, status: 200 },
    { body: { status: 'unknown' }, status: 400 },
  ])('validates and changes tenant status', async ({ body, status }) => {
    const sql = new FakeSql([{ id: 'tenant-1', name: 'SAMPLE_KOBO', status: 'active', created_at: '2026-01-01' }]);
    const response = await invokeHandler(getHandler(tenantHandlers(dependencies(sql)), 'admin.tenant.status.change'), {
      method: 'POST',
      path: '/admin/tenants/tenant-1/status',
      route: '/admin/tenants/:tenantId/status',
      session,
      body,
    });
    expect(response.status).toBe(status);
    if (status === 200)
      expect(await response.json()).toEqual({
        tenant: { id: 'tenant-1', name: 'SAMPLE_KOBO', status: 'suspended', createdAt: '2026-01-01' },
      });
  });

  it('returns not_found without writing a missing tenant', async () => {
    const sql = new FakeSql([null]);
    const response = await invokeHandler(getHandler(tenantHandlers(dependencies(sql)), 'admin.tenant.status.change'), {
      method: 'POST',
      path: '/admin/tenants/missing/status',
      route: '/admin/tenants/:tenantId/status',
      session,
      body: { status: 'active' },
    });
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: expect.objectContaining({ code: 'not_found' }) });
    expect(sql.calls.some(({ method }) => method === 'run')).toBe(false);
  });

  it('writes the tenant status and audit log', async () => {
    const sql = new FakeSql([{ id: 'tenant-1', name: 'SAMPLE_KOBO', status: 'active', created_at: '2026-01-01' }]);
    const response = await invokeHandler(getHandler(tenantHandlers(dependencies(sql)), 'admin.tenant.status.change'), {
      method: 'POST',
      path: '/admin/tenants/tenant-1/status',
      route: '/admin/tenants/:tenantId/status',
      session,
      body: { status: 'suspended' },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      tenant: { id: 'tenant-1', name: 'SAMPLE_KOBO', status: 'suspended', createdAt: '2026-01-01' },
    });
    expect(sql.calls).toContainEqual({
      method: 'run',
      sql: 'UPDATE tenants SET status = ? WHERE id = ?',
      params: ['suspended', 'tenant-1'],
    });
    expect(
      sql.calls.some(
        ({ sql: statement, params }) =>
          statement.includes('INSERT INTO audit_logs') && params[3] === 'tenant.suspend' && params[6] === 'success',
      ),
    ).toBe(true);
  });
});
