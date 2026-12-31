import { describe, expect, it } from 'vitest';
import { roleHandlers } from './roleHandlers';
import { dependencies, FakeSql, getHandler, invokeHandler, session } from './testing/HandlerHarness';

const roleWriterSession = {
  ...session,
  actor: { ...session.actor, permissions: ['InquiryHandling'] as const },
};

describe('roleHandlers', () => {
  it('maps role list rows and permissions', async () => {
    const sql = new FakeSql(
      [],
      [[{ id: 'role-1', tenant_id: 'tenant-1', kind: 'owner', name: 'Owner' }], [{ permission: 'InquiryHandling' }]],
    );
    const response = await invokeHandler(getHandler(roleHandlers(dependencies(sql)), 'role.list'), {
      path: '/tenants/tenant-1/roles',
      route: '/tenants/:tenantId/roles',
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      roles: [{ id: 'role-1', name: 'Owner', kind: 'owner', permissions: ['InquiryHandling'], userCount: 0 }],
    });
  });

  it('creates a custom role with a 201 response', async () => {
    const sql = new FakeSql([null]);
    const response = await invokeHandler(getHandler(roleHandlers(dependencies(sql)), 'role.create'), {
      method: 'POST',
      path: '/tenants/tenant-1/roles',
      route: '/tenants/:tenantId/roles',
      session: roleWriterSession,
      body: { name: 'Operator', permissions: ['InquiryHandling'] },
    });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      role: { id: 'generated-id', name: 'Operator', kind: 'custom', permissions: ['InquiryHandling'], userCount: 0 },
    });
    expect(sql.calls).toContainEqual({
      method: 'run',
      sql: 'INSERT INTO roles (id, tenant_id, kind, name) VALUES (?, ?, ?, ?)',
      params: ['generated-id', 'tenant-1', 'custom', 'Operator'],
    });
    expect(sql.calls).toContainEqual({
      method: 'run',
      sql: 'INSERT INTO role_permissions (role_id, permission) VALUES (?, ?)',
      params: ['generated-id', 'InquiryHandling'],
    });
    expect(
      sql.calls.some(
        ({ sql: statement, params }) =>
          statement.includes('INSERT INTO audit_logs') && params[3] === 'role.create' && params[6] === 'success',
      ),
    ).toBe(true);
  });

  it.each([
    { name: 'invalid input', rows: [null], body: { name: '', permissions: [] }, code: 'invalid_input', status: 400 },
    {
      name: 'conflict',
      rows: [{ id: 'role-1', tenant_id: 'tenant-1', kind: 'custom', name: 'Operator' }],
      body: { name: 'Operator', permissions: ['InquiryHandling'] },
      code: 'conflict',
      status: 409,
    },
  ] as const)('maps role.create $name', async ({ rows, body, code, status }) => {
    const response = await invokeHandler(getHandler(roleHandlers(dependencies(new FakeSql(rows))), 'role.create'), {
      method: 'POST',
      path: '/tenants/tenant-1/roles',
      route: '/tenants/:tenantId/roles',
      session: roleWriterSession,
      body,
    });
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: expect.objectContaining({ code }) });
  });
});
