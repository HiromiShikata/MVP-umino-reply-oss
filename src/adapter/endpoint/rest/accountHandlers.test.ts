import { describe, expect, it } from 'vitest';
import { accountHandlers } from './accountHandlers';
import { dependencies, FakeSql, getHandler, invokeHandler, session } from './testing/HandlerHarness';

describe('accountHandlers', () => {
  it.each(['account.read', 'account.update', 'account.password.change'] as const)(
    'requires a session for %s',
    async (id) => {
      const response = await invokeHandler(getHandler(accountHandlers(dependencies(new FakeSql([]))), id), {
        method: id === 'account.read' ? 'GET' : 'POST',
      });
      expect(response.status).toBe(401);
    },
  );

  it('returns the updated normalized account', async () => {
    const sql = new FakeSql([
      null,
      { id: 'role-1', tenant_id: 'tenant-1', kind: 'owner', name: 'Owner' },
      { id: 'tenant-1', name: 'SAMPLE_KOBO', status: 'active', created_at: '2026-01-01' },
    ]);
    const response = await invokeHandler(getHandler(accountHandlers(dependencies(sql)), 'account.update'), {
      method: 'POST',
      session,
      body: { displayName: 'New Name', email: 'OWNER@EXAMPLE.COM' },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      user: expect.objectContaining({ displayName: 'New Name', email: 'owner@example.com' }),
    });
    expect(sql.calls).toContainEqual({
      method: 'run',
      sql: 'UPDATE users SET display_name = ?, email = ? WHERE id = ?',
      params: ['New Name', 'owner@example.com', 'user-1'],
    });
    expect(
      sql.calls.some(
        ({ sql: statement, params }) =>
          statement.includes('INSERT INTO audit_logs') && params[3] === 'account.update' && params[6] === 'success',
      ),
    ).toBe(true);
  });

  it('validates password change input', async () => {
    const response = await invokeHandler(
      getHandler(accountHandlers(dependencies(new FakeSql([]))), 'account.password.change'),
      {
        method: 'POST',
        session,
        body: { currentPassword: 'x', newPassword: 'short' },
      },
    );
    expect(response.status).toBe(400);
  });

  it('reads the complete account view', async () => {
    const sql = new FakeSql([
      { id: 'role-1', tenant_id: 'tenant-1', kind: 'owner', name: 'Owner' },
      { id: 'tenant-1', name: 'SAMPLE_KOBO', status: 'active', created_at: '2026-01-01' },
    ]);
    const response = await invokeHandler(getHandler(accountHandlers(dependencies(sql)), 'account.read'), { session });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      user: {
        id: 'user-1',
        email: 'owner@example.com',
        displayName: 'Owner',
        roleKind: 'owner',
        roleName: 'Owner',
        tenantId: 'tenant-1',
        tenantName: 'SAMPLE_KOBO',
        permissions: [],
      },
    });
  });

  it('returns conflict without writing an account update', async () => {
    const sql = new FakeSql([
      {
        id: 'other',
        tenant_id: 'tenant-1',
        role_id: 'role-1',
        role_kind: 'owner',
        email: 'used@example.com',
        display_name: 'Other',
        status: 'active',
        password_hash: 'password:x',
      },
    ]);
    const response = await invokeHandler(getHandler(accountHandlers(dependencies(sql)), 'account.update'), {
      method: 'POST',
      session,
      body: { displayName: 'New', email: 'used@example.com' },
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: { code: 'conflict', message: 'このメールアドレスは使われています。' },
    });
    expect(sql.calls.some(({ method }) => method === 'run')).toBe(false);
  });

  it.each([
    { name: 'unknown user', rows: [null], code: 'not_found', status: 404 },
    {
      name: 'wrong password',
      rows: [
        {
          id: 'user-1',
          tenant_id: 'tenant-1',
          role_id: 'role-1',
          role_kind: 'owner',
          email: session.user.email,
          display_name: 'Owner',
          status: 'active',
          password_hash: 'password:correct',
        },
      ],
      code: 'invalid_credentials',
      status: 401,
    },
  ] as const)('maps password change $name', async ({ rows, code, status }) => {
    const response = await invokeHandler(
      getHandler(accountHandlers(dependencies(new FakeSql(rows))), 'account.password.change'),
      {
        method: 'POST',
        session,
        cookie: 'sample-kobo_reply_session=kept',
        body: { currentPassword: 'wrong', newPassword: 'long-enough-password' },
      },
    );
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: expect.objectContaining({ code }) });
  });

  it('changes the password and removes other sessions', async () => {
    const sql = new FakeSql([
      {
        id: 'user-1',
        tenant_id: 'tenant-1',
        role_id: 'role-1',
        role_kind: 'owner',
        email: session.user.email,
        display_name: 'Owner',
        status: 'active',
        password_hash: 'password:correct',
      },
    ]);
    const response = await invokeHandler(getHandler(accountHandlers(dependencies(sql)), 'account.password.change'), {
      method: 'POST',
      session,
      cookie: 'sample-kobo_reply_session=kept',
      body: { currentPassword: 'correct', newPassword: 'long-enough-password' },
    });
    expect(response.status).toBe(204);
    expect(sql.calls).toContainEqual({
      method: 'run',
      sql: 'UPDATE users SET password_hash = ? WHERE id = ?',
      params: ['password:long-enough-password', 'user-1'],
    });
    expect(sql.calls).toContainEqual({
      method: 'run',
      sql: 'DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?',
      params: ['user-1', 'hash:kept'],
    });
    expect(
      sql.calls.some(
        ({ sql: statement, params }) =>
          statement.includes('INSERT INTO audit_logs') &&
          params[3] === 'account.password.change' &&
          params[6] === 'success',
      ),
    ).toBe(true);
  });
});
