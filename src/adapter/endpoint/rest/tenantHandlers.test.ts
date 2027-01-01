import { describe, expect, it } from 'vitest';
import { createFixtureApp, SIGN_IN_EMAIL, signIn, TENANT_OTHER, TENANT_SAMPLE_KOBO } from './testing/AppFixture';

const requestJson = (app: Parameters<typeof signIn>[0], method: string, path: string, body: unknown, cookie?: string) =>
  app.request(path, {
    method,
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });

describe('tenant handlers', () => {
  it('registers and removes tenant phone numbers idempotently with tenant isolation and audit records', async () => {
    const { app, db } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.superAdmin);
    const detailBefore = await app.request(`/api/v1/admin/tenants/${TENANT_SAMPLE_KOBO}`, { headers: { cookie } });
    expect(detailBefore.status).toBe(200);
    expect((await detailBefore.json()) as { phoneNumbers: unknown[] }).toMatchObject({ phoneNumbers: [] });

    const registered = await requestJson(
      app,
      'POST',
      `/api/v1/admin/tenants/${TENANT_SAMPLE_KOBO}/phone-numbers`,
      { phoneNumber: '+15550100001' },
      cookie,
    );
    expect(registered.status).toBe(200);
    const line = (await registered.json()) as { phoneNumber: { id: string; phoneNumber: string } };
    expect(line.phoneNumber).toMatchObject({ phoneNumber: '+15550100001' });

    const duplicate = await requestJson(
      app,
      'POST',
      `/api/v1/admin/tenants/${TENANT_SAMPLE_KOBO}/phone-numbers`,
      { phoneNumber: '+15550100001' },
      cookie,
    );
    expect(duplicate.status).toBe(200);
    expect(((await duplicate.json()) as { phoneNumber: { id: string } }).phoneNumber.id).toBe(line.phoneNumber.id);
    expect(
      (
        await requestJson(
          app,
          'POST',
          `/api/v1/admin/tenants/${TENANT_OTHER}/phone-numbers`,
          { phoneNumber: '+15550100001' },
          cookie,
        )
      ).status,
    ).toBe(409);
    expect(
      (
        await requestJson(
          app,
          'POST',
          `/api/v1/admin/tenants/${TENANT_SAMPLE_KOBO}/phone-numbers`,
          { phoneNumber: '15550100001' },
          cookie,
        )
      ).status,
    ).toBe(400);

    const removed = await app.request(
      `/api/v1/admin/tenants/${TENANT_SAMPLE_KOBO}/phone-numbers/${line.phoneNumber.id}`,
      {
        method: 'DELETE',
        headers: { cookie },
      },
    );
    expect(removed.status).toBe(200);
    expect(await removed.json()).toEqual({ phoneNumber: null });
    const removedAgain = await app.request(
      `/api/v1/admin/tenants/${TENANT_SAMPLE_KOBO}/phone-numbers/${line.phoneNumber.id}`,
      { method: 'DELETE', headers: { cookie } },
    );
    expect(removedAgain.status).toBe(200);
    expect(
      db.prepare("SELECT action FROM audit_logs WHERE action IN ('phone_line.create', 'phone_line.delete')").all(),
    ).toEqual([{ action: 'phone_line.create' }, { action: 'phone_line.delete' }]);
  });

  it('creates a tenant and lets its invited owner accept and sign in', async () => {
    const { app, db, mail } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.superAdmin);
    const created = await requestJson(
      app,
      'POST',
      '/api/v1/admin/tenants',
      { name: '新テナント', ownerEmail: 'new.owner@example.test' },
      cookie,
    );

    expect(created.status).toBe(201);
    const tenantId = ((await created.json()) as { id: string }).id;
    expect(tenantId).toEqual(expect.any(String));
    expect(mail.sent).toHaveLength(1);
    expect(mail.sent[0]).toMatchObject({ to: 'new.owner@example.test' });
    const token = /\/invitations\/([^\s/]+)/.exec(mail.sent[0]?.body ?? '')?.[1] ?? '';
    expect(token).not.toBe('');

    const preview = await app.request(`/api/v1/invitations/${token}`);
    expect(preview.status).toBe(200);
    await expect(preview.json()).resolves.toMatchObject({
      email: 'new.owner@example.test',
      tenantName: '新テナント',
      roleName: 'Owner',
    });

    const accepted = await requestJson(app, 'POST', `/api/v1/invitations/${token}/accept`, {
      displayName: '新しいオーナー',
      password: 'a-valid-password',
    });
    expect(accepted.status).toBe(200);
    expect(
      db.prepare('SELECT tenant_id, role_id FROM users WHERE email = ?').get('new.owner@example.test'),
    ).toMatchObject({
      tenant_id: tenantId,
      role_id: expect.any(String),
    });
    const signInResponse = await requestJson(app, 'POST', '/api/v1/session', {
      email: 'new.owner@example.test',
      password: 'a-valid-password',
    });
    expect(signInResponse.status).toBe(200);
  });

  it('does not create a tenant, role or invitation when its invitation mail fails', async () => {
    const { app, db, mail } = await createFixtureApp({ mailFailure: true });
    const cookie = await signIn(app, SIGN_IN_EMAIL.superAdmin);
    const before = db.prepare('SELECT COUNT(*) AS count FROM tenants').get() as { count: number };
    const response = await requestJson(
      app,
      'POST',
      '/api/v1/admin/tenants',
      { name: '送信失敗テナント', ownerEmail: 'new.owner@example.test' },
      cookie,
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: {
        code: 'mail_failed',
        message: '招待メールを送れなかったため、テナントは作成されていません。もう一度お試しください。',
      },
    });
    expect(db.prepare('SELECT COUNT(*) AS count FROM tenants').get()).toEqual(before);
    expect(db.prepare('SELECT COUNT(*) AS count FROM roles').get()).toEqual({ count: 4 });
    expect(db.prepare('SELECT COUNT(*) AS count FROM invitations').get()).toEqual({ count: 0 });
    expect(mail.sent).toHaveLength(0);
  });

  it.each([
    ['existing user', 'owner@example.com', 'conflict', 409],
    ['invalid email', 'not-an-email', 'invalid_input', 400],
  ])('rejects %s without creating anything or sending mail', async (_name, ownerEmail, code, status) => {
    const { app, db, mail } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.superAdmin);
    const response = await requestJson(
      app,
      'POST',
      '/api/v1/admin/tenants',
      { name: '拒否テナント', ownerEmail },
      cookie,
    );

    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toMatchObject({ error: { code } });
    expect(db.prepare('SELECT COUNT(*) AS count FROM tenants').get()).toEqual({ count: 2 });
    expect(db.prepare('SELECT COUNT(*) AS count FROM roles').get()).toEqual({ count: 4 });
    expect(db.prepare('SELECT COUNT(*) AS count FROM invitations').get()).toEqual({ count: 0 });
    expect(mail.sent).toHaveLength(0);
  });

  it('lets SuperAdmin list, create and read tenants with count-only usage', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.superAdmin);
    expect((await app.request('/api/v1/admin/tenants', { headers: { cookie } })).status).toBe(200);
    const created = await app.request('/api/v1/admin/tenants', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: '新テナント', ownerEmail: 'owner@example.test' }),
    });
    expect(created.status).toBe(201);
    const tenantId = ((await created.json()) as { id: string }).id;
    const read = await app.request(`/api/v1/admin/tenants/${tenantId}`, { headers: { cookie } });
    expect(read.status).toBe(200);
    const body = (await read.json()) as { usage: Record<string, unknown> };
    expect(body.usage).toEqual({
      users: expect.any(Number),
      organizations: expect.any(Number),
      inquiries: expect.any(Number),
      calls: expect.any(Number),
      answerDocuments: expect.any(Number),
      callDurationSeconds: expect.any(Number),
    });
    expect(JSON.stringify(body)).not.toMatch(/message|transcript|audio/);
  });

  it('refuses tenant administration to a tenant user and records stop/resume', async () => {
    const { app } = await createFixtureApp();
    const owner = await signIn(app, SIGN_IN_EMAIL.owner);
    const superAdmin = await signIn(app, SIGN_IN_EMAIL.superAdmin);
    expect((await app.request('/api/v1/admin/tenants', { headers: { cookie: owner } })).status).toBe(403);
    for (const status of ['suspended', 'active']) {
      expect(
        (
          await app.request(`/api/v1/admin/tenants/${TENANT_SAMPLE_KOBO}/status`, {
            method: 'PUT',
            headers: { cookie: superAdmin, 'content-type': 'application/json' },
            body: JSON.stringify({ status }),
          })
        ).status,
      ).toBe(200);
    }
    const auditLogs = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/audit-logs`, {
      headers: { cookie: owner },
    });
    expect(auditLogs.status).toBe(200);
    expect((await auditLogs.json()) as { auditLogs: { action: string }[] }).toMatchObject({
      auditLogs: expect.arrayContaining([
        expect.objectContaining({ action: 'tenant.suspend' }),
        expect.objectContaining({ action: 'tenant.resume' }),
      ]),
    });
  });

  it('refuses sign-in and resolves an existing session as unauthenticated while suspended', async () => {
    const { app } = await createFixtureApp();
    const owner = await signIn(app, SIGN_IN_EMAIL.owner);
    const superAdmin = await signIn(app, SIGN_IN_EMAIL.superAdmin);
    await app.request(`/api/v1/admin/tenants/${TENANT_SAMPLE_KOBO}/status`, {
      method: 'PUT',
      headers: { cookie: superAdmin, 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'suspended' }),
    });
    const signInResponse = await app.request('/api/v1/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: SIGN_IN_EMAIL.owner, password: 'correct-horse-battery' }),
    });
    expect(signInResponse.status).toBe(401);
    expect(await signInResponse.json()).toMatchObject({ error: { code: 'invalid_credentials' } });
    expect((await app.request('/api/v1/session', { headers: { cookie: owner } })).status).toBe(401);
  });
});
