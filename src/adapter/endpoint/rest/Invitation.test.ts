import { describe, expect, it } from 'vitest';
import { webCryptoRuntime } from '../../crypto/WebCryptoRuntime';
import {
  createFixtureApp,
  PERMISSION_LIST,
  ROLE_OWNER_SAMPLE_KOBO,
  ROLE_STAFF,
  signIn,
  TENANT_OTHER,
  TENANT_SAMPLE_KOBO,
} from './testing/AppFixture';

const requestJson = (app: Parameters<typeof signIn>[0], method: string, path: string, body: unknown, cookie?: string) =>
  app.request(path, {
    method,
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });

const createInvitation = async (nowIso = '2026-12-28T00:00:00.000Z') => {
  const fixture = await createFixtureApp({ nowIso });
  const cookie = await signIn(fixture.app, 'owner@example.com');
  const response = await requestJson(
    fixture.app,
    'POST',
    `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/invitations`,
    { email: 'new.member@example.com', roleId: ROLE_STAFF },
    cookie,
  );
  const body = (await response.json()) as { invitation: { id: string; expiresAt: string } };
  const token = /\/invitations\/([^\s/]+)/.exec(fixture.mail.sent[0]?.body ?? '')?.[1] ?? '';
  return { ...fixture, cookie, response, body, token };
};

describe('invitation create', () => {
  it('creates a 72-hour invitation and records one mail containing its token', async () => {
    const { response, body, mail } = await createInvitation();
    expect(response.status).toBe(201);
    expect(body.invitation.expiresAt).toBe('2027-01-02T00:00:00.000Z');
    expect(mail.sent).toHaveLength(1);
    expect(mail.sent[0]).toMatchObject({ to: 'new.member@example.com' });
    expect(mail.sent[0]?.body).toMatch(/\/invitations\/[^\s/]+/);
  });

  it('uses the configured public base URL instead of the request origin', async () => {
    const { app, mail } = await createFixtureApp({ publicBaseUrl: 'https://configured.example' });
    const cookie = await signIn(app, 'owner@example.com');
    const response = await requestJson(
      app,
      'POST',
      'https://invitation-origin.example/api/v1/tenants/tenant-sample-kobo/invitations',
      { email: 'new.member@example.com', roleId: ROLE_STAFF },
      cookie,
    );
    expect(response.status).toBe(201);
    expect(mail.sent[0]?.body).toMatch(/https:\/\/configured\.example\/invitations\/[^\s/]+/);
  });

  it('stores only a hash of the token', async () => {
    const { db, token } = await createInvitation();
    const row = db.prepare('SELECT * FROM invitations').get() as Record<string, unknown>;
    expect(Object.values(row).filter((value) => typeof value === 'string')).not.toContain(token);
  });

  it('returns a mail failure without retaining the invitation', async () => {
    const { app, db, mail } = await createFixtureApp({ mailFailure: true });
    const cookie = await signIn(app, 'owner@example.com');
    const response = await requestJson(
      app,
      'POST',
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/invitations`,
      { email: 'new.member@example.com', roleId: ROLE_STAFF },
      cookie,
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: 'mail_failed', message: expect.stringMatching(/mail|メール/i) },
    });
    expect(db.prepare('SELECT COUNT(*) AS count FROM invitations').get()).toMatchObject({ count: 0 });
    const list = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/invitations`, { headers: { cookie } });
    expect(list.status).toBe(200);
    await expect(list.json()).resolves.toEqual({ invitations: [] });
    expect(mail.sent).toHaveLength(0);
  });

  it('allows only an owner to create an owner invitation', async () => {
    const { app, db, mail } = await createFixtureApp();
    for (const permission of PERMISSION_LIST.slice(1)) {
      db.prepare('INSERT INTO role_permissions (role_id, permission) VALUES (?, ?)').run(ROLE_STAFF, permission);
    }
    const staffCookie = await signIn(app, 'staff@example.com');
    const staffResponse = await requestJson(
      app,
      'POST',
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/invitations`,
      { email: 'staff-created-owner@example.com', roleId: ROLE_OWNER_SAMPLE_KOBO },
      staffCookie,
    );

    expect(staffResponse.status).toBe(403);
    expect(db.prepare('SELECT COUNT(*) AS count FROM invitations').get()).toMatchObject({ count: 0 });
    expect(mail.sent).toHaveLength(0);

    const ownerCookie = await signIn(app, 'owner@example.com');
    const ownerResponse = await requestJson(
      app,
      'POST',
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/invitations`,
      { email: 'owner-created-owner@example.com', roleId: ROLE_OWNER_SAMPLE_KOBO },
      ownerCookie,
    );

    expect(ownerResponse.status).toBe(201);
    expect(db.prepare('SELECT COUNT(*) AS count FROM invitations').get()).toMatchObject({ count: 1 });
    expect(mail.sent).toHaveLength(1);
  });

  it.each([
    ['existing user', { email: 'owner@example.com', roleId: ROLE_STAFF }, 409],
    ['malformed email', { email: 'bad-email', roleId: ROLE_STAFF }, 400],
    ['role from another tenant', { email: 'new@example.com', roleId: 'role-owner-other' }, 400],
  ])('rejects %s without sending mail', async (_name, body, status) => {
    const { app, mail } = await createFixtureApp();
    const cookie = await signIn(app, 'owner@example.com');
    const response = await requestJson(app, 'POST', `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/invitations`, body, cookie);
    expect(response.status).toBe(status);
    expect(mail.sent).toHaveLength(0);
  });
});

describe('invitation preview and accept', () => {
  it('accepts a superAdmin invitation with no tenant or organizations', async () => {
    const { app, db } = await createFixtureApp();
    const token = 'super-admin-invitation-token';
    const runtime = webCryptoRuntime();
    db.prepare(
      'INSERT INTO invitations (id, tenant_id, email, role_id, token_hash, status, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(
      'invitation-super-admin',
      TENANT_SAMPLE_KOBO,
      'new-superadmin@example.test',
      'role-superadmin',
      await runtime.hashSecret(token),
      'pending',
      '2027-01-02T00:00:00.000Z',
      '2026-12-30T00:00:00.000Z',
    );
    const response = await requestJson(app, 'POST', `/api/v1/invitations/${token}/accept`, {
      displayName: '新しい管理者',
      password: 'a-valid-password',
    });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ user: { tenantId: null, organizationIds: [] } });
    expect(db.prepare('SELECT tenant_id FROM users WHERE email = ?').get('new-superadmin@example.test')).toEqual({
      tenant_id: null,
    });
    expect(
      db
        .prepare(
          'SELECT COUNT(*) AS count FROM user_viewable_organizations WHERE user_id = (SELECT id FROM users WHERE email = ?)',
        )
        .get('new-superadmin@example.test'),
    ).toMatchObject({ count: 0 });
  });
  it('previews a fresh invitation', async () => {
    const { app, token } = await createInvitation();
    const response = await app.request(`/api/v1/invitations/${token}`);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      tenantName: '株式会社星砂ラボ',
      email: 'new.member@example.com',
      roleName: '担当者',
      expiresAt: '2027-01-02T00:00:00.000Z',
    });
  });

  it('returns not_found for an unknown token', async () => {
    const { app } = await createFixtureApp();
    const response = await app.request('/api/v1/invitations/unknown-token');
    expect(response.status).toBe(404);
  });

  it.each([
    ['one millisecond before', '2027-01-01T23:59:59.999Z', 200],
    ['at expiry', '2027-01-02T00:00:00.000Z', 410],
    ['after expiry', '2027-01-02T00:00:00.001Z', 410],
  ])('handles expiry %s', async (_name, nowIso, status) => {
    const { app, token } = await createInvitation(nowIso);
    const response = await app.request(`/api/v1/invitations/${token}`);
    expect(response.status).toBe(status);
  });

  it('keeps an invitation usable after a short-password refusal', async () => {
    const { app, db, token } = await createInvitation();
    const response = await requestJson(app, 'POST', `/api/v1/invitations/${token}/accept`, {
      displayName: '新メンバー',
      password: 'short',
    });
    expect(response.status).toBe(400);
    expect(
      db.prepare('SELECT COUNT(*) AS count FROM users WHERE email = ?').get('new.member@example.com'),
    ).toMatchObject({ count: 0 });
    expect((await app.request(`/api/v1/invitations/${token}`)).status).toBe(200);
  });

  it('accepts once, creates the user, and rejects later preview and accept', async () => {
    const { app, db, token } = await createInvitation();
    const accepted = await requestJson(app, 'POST', `/api/v1/invitations/${token}/accept`, {
      displayName: '新メンバー',
      password: 'a-valid-password',
    });
    expect(accepted.status).toBe(200);
    expect(accepted.headers.get('set-cookie')).toContain('sample-kobo_reply_session=');
    expect(
      db.prepare('SELECT tenant_id, role_id FROM users WHERE email = ?').get('new.member@example.com'),
    ).toMatchObject({ tenant_id: TENANT_SAMPLE_KOBO, role_id: ROLE_STAFF });
    expect((await app.request(`/api/v1/invitations/${token}`)).status).toBe(410);
    expect(
      (
        await requestJson(app, 'POST', `/api/v1/invitations/${token}/accept`, {
          displayName: 'Again',
          password: 'another-valid-password',
        })
      ).status,
    ).toBe(410);
    expect(
      (
        await requestJson(app, 'POST', '/api/v1/session', {
          email: 'new.member@example.com',
          password: 'a-valid-password',
        })
      ).status,
    ).toBe(200);
  });

  it('does not create a user after expiry', async () => {
    const { app, db, token } = await createInvitation('2027-01-02T00:00:00.000Z');
    const response = await requestJson(app, 'POST', `/api/v1/invitations/${token}/accept`, {
      displayName: '新メンバー',
      password: 'a-valid-password',
    });
    expect(response.status).toBe(410);
    expect(
      db.prepare('SELECT COUNT(*) AS count FROM users WHERE email = ?').get('new.member@example.com'),
    ).toMatchObject({ count: 0 });
  });
});

describe('invitation tenant isolation', () => {
  it('hides pending SuperAdmin invitations from a tenant invitation list', async () => {
    const { app, db } = await createFixtureApp();
    const invitations = [
      {
        id: 'invitation-superadmin',
        email: 'superadmin-invite@example.com',
        roleId: 'role-superadmin',
        included: false,
      },
      { id: 'invitation-owner', email: 'owner-invite@example.com', roleId: ROLE_OWNER_SAMPLE_KOBO, included: true },
      { id: 'invitation-staff', email: 'staff-invite@example.com', roleId: ROLE_STAFF, included: true },
    ];
    for (const invitation of invitations) {
      db.prepare(
        'INSERT INTO invitations (id, tenant_id, email, role_id, token_hash, status, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(
        invitation.id,
        TENANT_SAMPLE_KOBO,
        invitation.email,
        invitation.roleId,
        `${invitation.id}-hash`,
        'pending',
        '2027-01-02T00:00:00.000Z',
        '2026-12-30T00:00:00.000Z',
      );
    }

    const cookie = await signIn(app, 'owner@example.com');
    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/invitations`, { headers: { cookie } });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { invitations: readonly { email: string }[] };
    const emails = body.invitations.map(({ email }) => email);
    for (const invitation of invitations) {
      expect(emails.includes(invitation.email)).toBe(invitation.included);
    }
  });

  it('returns not_found for another tenant invitation endpoint', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, 'owner@example.com');
    const response = await requestJson(
      app,
      'POST',
      `/api/v1/tenants/${TENANT_OTHER}/invitations`,
      { email: 'new@example.com', roleId: ROLE_STAFF },
      cookie,
    );
    expect(response.status).toBe(404);
  });
});
