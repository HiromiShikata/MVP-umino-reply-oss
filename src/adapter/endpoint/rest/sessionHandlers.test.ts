import { describe, expect, it } from 'vitest';
import { sessionHandlers } from './sessionHandlers';
import { dependencies, FakeSql, getHandler, invokeHandler, session } from './testing/HandlerHarness';

describe('sessionHandlers', () => {
  it.each([
    ['session.read', 'GET', 401],
    ['session.delete', 'DELETE', 401],
  ] as const)('rejects %s without a session', async (id, method, status) => {
    const response = await invokeHandler(getHandler(sessionHandlers(dependencies(new FakeSql([]))), id), { method });
    expect(response.status).toBe(status);
  });

  it('reads the session user', async () => {
    const sql = new FakeSql([
      { id: 'role-1', tenant_id: 'tenant-1', kind: 'owner', name: 'Owner' },
      { id: 'tenant-1', name: 'SAMPLE_KOBO', status: 'active', created_at: '2026-01-01' },
    ]);
    const response = await invokeHandler(getHandler(sessionHandlers(dependencies(sql)), 'session.read'), { session });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ user: expect.objectContaining({ id: 'user-1', roleName: 'Owner' }) });
  });

  it('deletes the session and expires the cookie', async () => {
    const sql = new FakeSql([]);
    const response = await invokeHandler(getHandler(sessionHandlers(dependencies(sql)), 'session.delete'), {
      method: 'DELETE',
      session,
      cookie: 'sample-kobo_reply_session=token',
    });
    expect(response.status).toBe(204);
    expect(response.headers.get('set-cookie')).toContain('sample-kobo_reply_session=;');
    expect(sql.calls).toContainEqual({
      method: 'run',
      sql: 'DELETE FROM sessions WHERE token_hash = ?',
      params: ['hash:token'],
    });
  });

  it('parses session.create requests before calling dependencies', async () => {
    const response = await invokeHandler(getHandler(sessionHandlers(dependencies(new FakeSql([]))), 'session.create'), {
      method: 'POST',
      body: { email: 'not-an-email', password: '' },
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { code: 'invalid_input', message: '入力を確かめてください。' } });
  });

  it.each([
    { name: 'invalid credentials', firstRows: [null], allRows: [[]], expected: 'invalid_credentials', status: 401 },
    {
      name: 'too many requests',
      firstRows: [],
      allRows: [
        Array.from({ length: 30 }, (_, index) => ({
          id: `old-${index}`,
          email: 'owner@example.com',
          client_address: 'unknown',
          occurred_at: '2026-12-30T00:00:00Z',
        })),
      ],
      expected: 'too_many_requests',
      status: 429,
    },
  ])('maps $name', async ({ firstRows, allRows, expected, status }) => {
    const response = await invokeHandler(
      getHandler(sessionHandlers(dependencies(new FakeSql(firstRows, allRows))), 'session.create'),
      {
        method: 'POST',
        body: { email: 'owner@example.com', password: 'wrong' },
      },
    );
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: expect.objectContaining({ code: expected }) });
  });

  it('creates a session with the response, cookie attributes, max age and SQL writes', async () => {
    const userRow = {
      id: 'user-1',
      tenant_id: 'tenant-1',
      role_id: 'role-1',
      role_kind: 'owner',
      email: 'owner@example.com',
      display_name: 'Owner',
      status: 'active',
      password_hash: 'password:correct',
    };
    const tenantRow = { id: 'tenant-1', name: 'SAMPLE_KOBO', status: 'active', created_at: '2026-01-01' };
    const sql = new FakeSql(
      [
        userRow,
        tenantRow,
        { ...userRow, password_hash: undefined },
        tenantRow,
        { id: 'role-1', name: 'Owner' },
        tenantRow,
      ],
      [[], []],
    );
    const response = await invokeHandler(getHandler(sessionHandlers(dependencies(sql)), 'session.create'), {
      method: 'POST',
      body: { email: 'OWNER@EXAMPLE.COM', password: 'correct' },
    });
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
      expiresAt: '2026-12-30T12:00:00.000Z',
    });
    expect(response.headers.get('set-cookie')).toContain(
      'sample-kobo_reply_session=generated-secret; Max-Age=43200; Path=/; HttpOnly; SameSite=Lax',
    );
    expect(sql.calls).toContainEqual({
      method: 'run',
      sql: 'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
      params: ['hash:generated-secret', 'user-1', '2026-12-30T12:00:00.000Z', '2026-12-30T00:00:00Z'],
    });
    expect(
      sql.calls.some(
        ({ sql: statement, params }) =>
          statement.includes('INSERT INTO sign_in_failures') && params[1] === 'owner@example.com',
      ),
    ).toBe(true);
    expect(
      sql.calls.some(
        ({ sql: statement, params }) =>
          statement.includes('INSERT INTO audit_logs') && params[3] === 'session.create' && params[6] === 'success',
      ),
    ).toBe(true);
  });
});
