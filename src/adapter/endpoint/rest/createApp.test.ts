import { describe, expect, it } from 'vitest';
import {
  createFixtureApp,
  FIXTURE_PASSWORD,
  ORG_DEVELOPMENT,
  ORG_HQ,
  ORG_PRODUCTION,
  ORG_SALES,
  SIGN_IN_EMAIL,
  signIn,
  TENANT_OTHER,
  TENANT_SAMPLE_KOBO,
} from './testing/AppFixture';

const post = (app: Awaited<ReturnType<typeof createFixtureApp>>['app'], path: string, body: unknown, cookie?: string) =>
  app.request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });

const get = (app: Awaited<ReturnType<typeof createFixtureApp>>['app'], path: string, cookie?: string) =>
  app.request(path, { headers: cookie ? { cookie } : {} });

describe('sign-in and sign-out', () => {
  it('returns 200 and a HttpOnly session cookie for the right password, and the same 401 for every failure', async () => {
    const { app } = await createFixtureApp();
    const ok = await post(app, '/api/v1/session', { email: SIGN_IN_EMAIL.owner, password: FIXTURE_PASSWORD });
    expect(ok.status).toBe(200);
    expect(ok.headers.get('set-cookie')).toContain('HttpOnly');
    expect(ok.headers.get('set-cookie')).toContain('SameSite=Lax');

    const wrongPassword = await post(app, '/api/v1/session', {
      email: SIGN_IN_EMAIL.owner,
      password: 'wrong-password-x',
    });
    const unknownEmail = await post(app, '/api/v1/session', {
      email: 'nobody@example.test',
      password: FIXTURE_PASSWORD,
    });
    const bodies = await Promise.all([wrongPassword.json(), unknownEmail.json()]);
    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(bodies[0]).toEqual(bodies[1]);
  });

  it('refuses sign-in of a suspended user', async () => {
    const { app, db } = await createFixtureApp();
    db.prepare("UPDATE users SET status = 'suspended' WHERE email = ?").run(SIGN_IN_EMAIL.staff);
    const response = await post(app, '/api/v1/session', { email: SIGN_IN_EMAIL.staff, password: FIXTURE_PASSWORD });
    expect(response.status).toBe(401);
  });

  it('rejects a malformed body with 400', async () => {
    const { app } = await createFixtureApp();
    const response = await app.request('/api/v1/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{',
    });
    expect(response.status).toBe(400);
  });

  it('returns the signed-in user, then 401 after sign-out', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const before = await get(app, '/api/v1/session', cookie);
    expect(before.status).toBe(200);
    expect(((await before.json()) as { user: { tenantId: string } }).user.tenantId).toBe(TENANT_SAMPLE_KOBO);

    const deleted = await app.request('/api/v1/session', { method: 'DELETE', headers: { cookie } });
    expect(deleted.status).toBe(204);
    expect((await get(app, '/api/v1/session', cookie)).status).toBe(401);
  });

  it('returns 401 for any protected endpoint without a session', async () => {
    const { app } = await createFixtureApp();
    expect((await get(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/users`)).status).toBe(401);
    expect((await get(app, '/api/v1/account')).status).toBe(401);
  });

  it('signs out a tenant user at once when the tenant is suspended', async () => {
    const { app } = await createFixtureApp();
    const ownerCookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const superCookie = await signIn(app, SIGN_IN_EMAIL.superAdmin);
    const suspend = await app.request(`/api/v1/admin/tenants/${TENANT_SAMPLE_KOBO}/status`, {
      method: 'PUT',
      headers: { cookie: superCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'suspended' }),
    });
    expect(suspend.status).toBe(200);
    expect((await get(app, '/api/v1/session', ownerCookie)).status).toBe(401);
  });
});

describe('tenant isolation', () => {
  it("returns 404 for another tenant's id on every tenant-scoped endpoint, even one with no permission", async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.staff);
    for (const path of [
      `/api/v1/tenants/${TENANT_OTHER}/users`,
      `/api/v1/tenants/${TENANT_OTHER}/roles`,
      `/api/v1/tenants/${TENANT_OTHER}/organizations`,
      `/api/v1/tenants/${TENANT_OTHER}/inquiries`,
      `/api/v1/tenants/${TENANT_OTHER}/audit-logs`,
    ]) {
      expect([path, (await get(app, path, cookie)).status]).toEqual([path, 404]);
    }
  });

  it('returns 404 for an unknown tenant id as well', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    expect((await get(app, '/api/v1/tenants/no-such-tenant/users', cookie)).status).toBe(404);
  });

  it("does not let another tenant's owner create a role in this tenant", async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.otherOwner);
    const response = await post(
      app,
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/roles`,
      { name: 'x', permissions: ['InquiryHandling'] },
      cookie,
    );
    expect(response.status).toBe(404);
  });
});

describe('permissions', () => {
  it.each([
    ['users', 'GET', '/users', 'UserOrganizationManagement'],
    ['roles', 'GET', '/roles', 'RoleManagement'],
    ['audit logs', 'GET', '/audit-logs', 'AuditLogViewing'],
    ['calls', 'GET', '/calls', 'CallRecordManagement'],
    ['knowledge documents', 'GET', '/knowledge-documents', 'KnowledgeManagement'],
    ['bot settings', 'GET', '/settings/bot', 'ResponseSettings'],
  ])('gives a user without the permission 403 for %s', async (_name, _method, path) => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.staff);
    expect((await get(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}${path}`, cookie)).status).toBe(403);
  });

  it('lets a user with the InquiryHandling permission pass the check and reach the handler', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.staff);
    expect((await get(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries`, cookie)).status).toBe(200);
  });

  it('lets the owner use every tenant permission', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    expect((await get(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/users`, cookie)).status).toBe(200);
    expect((await get(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/roles`, cookie)).status).toBe(200);
    expect((await get(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/audit-logs`, cookie)).status).toBe(200);
    expect((await get(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/calls`, cookie)).status).toBe(200);
  });
});

describe('SuperAdmin', () => {
  it('lists tenants', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.superAdmin);
    const response = await get(app, '/api/v1/admin/tenants', cookie);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { tenants: { id: string }[] };
    expect(body.tenants.map((tenant) => tenant.id).sort()).toEqual([TENANT_OTHER, TENANT_SAMPLE_KOBO].sort());
  });

  it.each([
    ['inquiries', '/inquiries'],
    ['inquiry detail', '/inquiries/inquiry-1'],
    ['calls', '/calls'],
    ['call recording', '/calls/inquiry-1/recording'],
    ['audit logs', '/audit-logs'],
    ['users', '/users'],
  ])('returns 403 for the %s of a tenant', async (_name, path) => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.superAdmin);
    expect((await get(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}${path}`, cookie)).status).toBe(403);
  });

  it('returns 403 for the tenant administration list to a tenant owner', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    expect((await get(app, '/api/v1/admin/tenants', cookie)).status).toBe(403);
  });
});

describe('roles', () => {
  it('creates a tenant role made of chosen permissions and lists it', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const created = await post(
      app,
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/roles`,
      { name: '問い合わせ係', permissions: ['InquiryHandling', 'CallRecordManagement'] },
      cookie,
    );
    expect(created.status).toBe(201);
    const listed = (await (await get(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/roles`, cookie)).json()) as {
      roles: { name: string; kind: string; permissions: string[] }[];
    };
    expect(listed.roles).toContainEqual({
      id: expect.any(String),
      name: '問い合わせ係',
      kind: 'custom',
      permissions: ['CallRecordManagement', 'InquiryHandling'],
      userCount: 0,
    });
  });

  it.each([
    ['an empty permission list', { name: '空', permissions: [] }, 400],
    ['a permission outside the seven', { name: '外', permissions: ['SuperPower'] }, 400],
    ['a blank name', { name: '   ', permissions: ['InquiryHandling'] }, 400],
    ['a duplicate name', { name: '担当者', permissions: ['InquiryHandling'] }, 409],
  ])('rejects %s', async (_name, body, status) => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    expect((await post(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/roles`, body, cookie)).status).toBe(status);
  });

  it('returns 403 when creating a role without the RoleManagement permission', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.staff);
    const response = await post(
      app,
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/roles`,
      { name: '新', permissions: ['InquiryHandling'] },
      cookie,
    );
    expect(response.status).toBe(403);
  });
});

describe('viewable organizations', () => {
  it('shows the owner every organization of the tenant', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const body = (await (await get(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/organizations`, cookie)).json()) as {
      organizations: { id: string }[];
    };
    expect(body.organizations.map((organization) => organization.id).sort()).toEqual(
      [ORG_HQ, ORG_SALES, ORG_PRODUCTION, ORG_DEVELOPMENT].sort(),
    );
  });

  it('shows a user the viewable organization and the organizations below it, and nothing else', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.staff);
    const body = (await (await get(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/organizations`, cookie)).json()) as {
      organizations: { id: string }[];
    };
    expect(body.organizations.map((organization) => organization.id).sort()).toEqual(
      [ORG_DEVELOPMENT, ORG_PRODUCTION].sort(),
    );
    expect(body.organizations.map((organization) => organization.id)).not.toContain(ORG_SALES);
  });
});

describe('audit log', () => {
  it('records sign-in and role creation, and the owner can read them', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    await post(
      app,
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/roles`,
      { name: '監査', permissions: ['AuditLogViewing'] },
      cookie,
    );
    const body = (await (await get(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/audit-logs`, cookie)).json()) as {
      auditLogs: { action: string; result: string }[];
    };
    const actions = body.auditLogs.map((log) => `${log.action}:${log.result}`);
    expect(actions).toContain('session.create:success');
    expect(actions).toContain('role.create:success');
  });

  it('records a failed sign-in', async () => {
    const { app, db } = await createFixtureApp();
    await post(app, '/api/v1/session', { email: SIGN_IN_EMAIL.owner, password: 'wrong-password-x' });
    const row = db
      .prepare("SELECT result FROM audit_logs WHERE action = 'session.create' AND result = 'failure'")
      .get();
    expect(row).toBeDefined();
  });

  it('cannot be updated or deleted', async () => {
    const { db } = await createFixtureApp();
    db.prepare(
      "INSERT INTO audit_logs (id, tenant_id, actor_user_id, action, target_type, target_id, result, occurred_at) VALUES ('log-1', 'tenant-sample-kobo', NULL, 'x', 'y', NULL, 'success', '2026-12-28T00:00:00.000Z')",
    ).run();
    expect(() => db.prepare("UPDATE audit_logs SET action = 'changed' WHERE id = 'log-1'").run()).toThrow(
      /append-only/,
    );
    expect(() => db.prepare("DELETE FROM audit_logs WHERE id = 'log-1'").run()).toThrow(/append-only/);
  });
});

describe('account', () => {
  it('returns 401 for a wrong current password and 400 for a short new password', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const wrong = await app.request('/api/v1/account/password', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ currentPassword: 'not-the-password', newPassword: 'a-new-long-password' }),
    });
    expect(wrong.status).toBe(401);
    const short = await app.request('/api/v1/account/password', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ currentPassword: FIXTURE_PASSWORD, newPassword: 'short' }),
    });
    expect(short.status).toBe(400);
  });

  it('changes the password so the new one signs in and the old one does not', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const changed = await app.request('/api/v1/account/password', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ currentPassword: FIXTURE_PASSWORD, newPassword: 'a-new-long-password' }),
    });
    expect(changed.status).toBe(204);
    expect(
      (await post(app, '/api/v1/session', { email: SIGN_IN_EMAIL.owner, password: FIXTURE_PASSWORD })).status,
    ).toBe(401);
    expect(
      (await post(app, '/api/v1/session', { email: SIGN_IN_EMAIL.owner, password: 'a-new-long-password' })).status,
    ).toBe(200);
  });
});

describe('contract coverage', () => {
  it('answers 404 for an unknown path', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    expect((await get(app, '/api/v1/no-such-endpoint', cookie)).status).toBe(404);
  });
});
