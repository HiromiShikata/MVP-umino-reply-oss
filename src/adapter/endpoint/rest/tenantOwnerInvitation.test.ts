import { describe, expect, it } from 'vitest';
import { createFixtureApp, SIGN_IN_EMAIL, signIn, TENANT_SAMPLE_KOBO } from './testing/AppFixture';

const requestJson = (app: Parameters<typeof signIn>[0], method: string, path: string, body: unknown, cookie?: string) =>
  app.request(path, {
    method,
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const createExpiredOwnerInvitation = async (fixture: Awaited<ReturnType<typeof createFixtureApp>>) => {
  const cookie = await signIn(fixture.app, SIGN_IN_EMAIL.superAdmin);
  const created = await requestJson(
    fixture.app,
    'POST',
    '/api/v1/admin/tenants',
    { name: '期限切れ招待テナント', ownerEmail: 'expired.owner@example.test' },
    cookie,
  );
  const tenantId = ((await created.json()) as { id: string }).id;
  fixture.db
    .prepare('UPDATE invitations SET expires_at = ? WHERE tenant_id = ?')
    .run('2026-12-28T00:00:00.000Z', tenantId);
  return { cookie, tenantId };
};

describe('tenant owner invitation resend', () => {
  it('reports the latest expired owner invitation and resends it with a new previewable invitation', async () => {
    const fixture = await createFixtureApp();
    const { cookie, tenantId } = await createExpiredOwnerInvitation(fixture);

    const detail = await fixture.app.request(`/api/v1/admin/tenants/${tenantId}`, { headers: { cookie } });
    expect(detail.status).toBe(200);
    await expect(detail.json()).resolves.toMatchObject({
      expiredOwnerInvitation: { email: 'expired.owner@example.test', expiresAt: '2026-12-28T00:00:00.000Z' },
      usage: expect.any(Object),
      aiUsage: expect.any(Object),
    });

    const response = await requestJson(
      fixture.app,
      'PUT',
      `/api/v1/admin/tenants/${tenantId}/owner-invitation`,
      undefined,
      cookie,
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      invitation: {
        email: 'expired.owner@example.test',
        expiresAt: '2026-12-31T00:00:00.000Z',
      },
    });
    expect(fixture.mail.sent).toHaveLength(2);
    expect(fixture.mail.sent[1]).toMatchObject({
      to: 'expired.owner@example.test',
      subject: fixture.mail.sent[0]?.subject,
    });
    const token = /\/invitations\/([^\s/]+)/.exec(fixture.mail.sent[1]?.body ?? '')?.[1] ?? '';
    expect(token).not.toBe('');
    await expect((await fixture.app.request(`/api/v1/invitations/${token}`)).json()).resolves.toMatchObject({
      roleName: 'Owner',
    });
    expect(
      fixture.db
        .prepare("SELECT COUNT(*) AS count FROM invitations WHERE tenant_id = ? AND status = 'pending'")
        .get(tenantId),
    ).toEqual({ count: 2 });
    expect(
      fixture.db
        .prepare('SELECT action, target_type, target_id FROM audit_logs WHERE action = ?')
        .get('tenant.ownerInvitation.resend'),
    ).toMatchObject({
      action: 'tenant.ownerInvitation.resend',
      target_type: 'tenant',
      target_id: tenantId,
    });
  });

  it('returns the existing unexpired invitation without sending or storing another one', async () => {
    const fixture = await createFixtureApp();
    const { cookie, tenantId } = await createExpiredOwnerInvitation(fixture);
    fixture.db
      .prepare('UPDATE invitations SET expires_at = ? WHERE tenant_id = ?')
      .run('2026-12-31T00:00:00.000Z', tenantId);
    const before = fixture.db.prepare('SELECT COUNT(*) AS count FROM invitations').get();
    const response = await requestJson(
      fixture.app,
      'PUT',
      `/api/v1/admin/tenants/${tenantId}/owner-invitation`,
      undefined,
      cookie,
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      invitation: { email: 'expired.owner@example.test', expiresAt: '2026-12-31T00:00:00.000Z' },
    });
    expect(fixture.mail.sent).toHaveLength(1);
    expect(fixture.db.prepare('SELECT COUNT(*) AS count FROM invitations').get()).toEqual(before);
  });

  it.each([
    ['joined owner', TENANT_SAMPLE_KOBO, 200, null],
    ['unknown tenant', 'unknown-tenant', 404, undefined],
  ])('handles %s', async (_name, tenantId, status, invitation) => {
    const fixture = await createFixtureApp();
    const cookie = await signIn(fixture.app, SIGN_IN_EMAIL.superAdmin);
    const response = await requestJson(
      fixture.app,
      'PUT',
      `/api/v1/admin/tenants/${tenantId}/owner-invitation`,
      undefined,
      cookie,
    );
    expect(response.status).toBe(status);
    if (invitation === null) await expect(response.json()).resolves.toEqual({ invitation: null });
  });

  it('returns not found when no owner invitation exists and no owner has joined', async () => {
    const fixture = await createFixtureApp();
    const cookie = await signIn(fixture.app, SIGN_IN_EMAIL.superAdmin);
    fixture.db.prepare('DELETE FROM users WHERE id = ?').run('user-owner');
    const response = await requestJson(
      fixture.app,
      'PUT',
      `/api/v1/admin/tenants/${TENANT_SAMPLE_KOBO}/owner-invitation`,
      undefined,
      cookie,
    );
    expect(response.status).toBe(404);
  });

  it('does not store a new invitation when mail delivery fails', async () => {
    const fixture = await createFixtureApp({ mailFailure: true });
    const cookie = await signIn(fixture.app, SIGN_IN_EMAIL.superAdmin);
    const tenantId = TENANT_SAMPLE_KOBO;
    fixture.db
      .prepare(
        'INSERT INTO invitations (id, tenant_id, email, role_id, token_hash, status, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .run(
        'expired-owner-invitation',
        tenantId,
        'expired.owner@example.test',
        'role-owner-sample-kobo',
        'expired-token-hash',
        'pending',
        '2026-12-28T00:00:00.000Z',
        '2026-12-27T00:00:00.000Z',
      );
    const before = fixture.db.prepare('SELECT COUNT(*) AS count FROM invitations').get();
    const response = await requestJson(
      fixture.app,
      'PUT',
      `/api/v1/admin/tenants/${tenantId}/owner-invitation`,
      undefined,
      cookie,
    );
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toMatchObject({ error: { code: 'mail_failed' } });
    expect(fixture.db.prepare('SELECT COUNT(*) AS count FROM invitations').get()).toEqual(before);
  });

  it.each([
    ['unauthenticated', undefined, 401],
    ['tenant owner', SIGN_IN_EMAIL.owner, 404],
  ])('refuses %s', async (_name, email, status) => {
    const fixture = await createFixtureApp();
    const { tenantId } = await createExpiredOwnerInvitation(fixture);
    const cookie = email ? await signIn(fixture.app, email) : undefined;
    const response = await requestJson(
      fixture.app,
      'PUT',
      `/api/v1/admin/tenants/${tenantId}/owner-invitation`,
      undefined,
      cookie,
    );
    expect(response.status).toBe(status);
  });
});
