import { describe, expect, it } from 'vitest';
import { API_V1_ENDPOINTS, type EndpointDefinition } from '../../../contract/v1/endpoints';
import {
  createFixtureApp,
  FIXTURE_PASSWORD,
  ORG_DEVELOPMENT,
  ORG_PRODUCTION,
  PERMISSION_LIST,
  SIGN_IN_EMAIL,
  signIn,
  TENANT_OTHER,
  TENANT_SAMPLE_KOBO,
  USER_STAFF,
} from './testing/AppFixture';

const api = (path: string) => `/api/v1${path}`;

const request = (
  app: Awaited<ReturnType<typeof createFixtureApp>>['app'],
  cookie: string,
  path: string,
  init: RequestInit = {},
) =>
  app.request(api(path), {
    ...init,
    headers: {
      ...(init.headers ?? {}),
      cookie,
    },
  });

const json = (body: unknown, method = 'POST'): RequestInit => ({
  method,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

const permissionEndpoints = API_V1_ENDPOINTS.filter(
  (
    endpoint,
  ): endpoint is EndpointDefinition & {
    auth: { kind: 'permission'; permission: (typeof PERMISSION_LIST)[number] };
  } => endpoint.implemented && endpoint.auth.kind === 'permission',
);

describe('foundation acceptance', () => {
  it('keeps tenant objects isolated', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const cases = [
      ['/tenants/:tenantId/users', 'GET', undefined],
      ['/tenants/:tenantId/organizations', 'GET', undefined],
      ['/tenants/:tenantId/roles', 'GET', undefined],
      ['/tenants/:tenantId/audit-logs', 'GET', undefined],
      ['/tenants/:tenantId/roles', 'POST', { name: '他テナント作成', permissions: ['RoleManagement'] }],
    ] as const;

    for (const [path, method, body] of cases) {
      const options = body === undefined ? { method } : json(body);
      const other = await request(app, cookie, path.replace(':tenantId', TENANT_OTHER), options);
      const unknown = await request(app, cookie, path.replace(':tenantId', 'tenant-unknown'), options);
      expect(other.status).toBe(404);
      expect(unknown.status).toBe(404);
    }
  });

  it('exposes exactly the seven owner capabilities', async () => {
    const { app } = await createFixtureApp();
    const owner = await signIn(app, SIGN_IN_EMAIL.owner);
    const ownerSession = await request(app, owner, '/session');
    const ownerBody = (await ownerSession.json()) as { user: { permissions: string[] } };
    expect(ownerBody.user.permissions).toEqual(expect.arrayContaining(PERMISSION_LIST));
    expect(ownerBody.user.permissions).toHaveLength(7);

    const staff = await signIn(app, SIGN_IN_EMAIL.staff);
    const staffSession = await request(app, staff, '/session');
    const staffBody = (await staffSession.json()) as { user: { permissions: string[] } };
    expect(staffBody.user.permissions).toEqual(['InquiryHandling']);

    for (const endpoint of permissionEndpoints) {
      const path = endpoint.path.replace(':tenantId', TENANT_SAMPLE_KOBO).replace(/:\w+/g, 'placeholder-id');
      const response = await request(
        app,
        staff,
        path,
        endpoint.method === 'GET' || endpoint.method === 'DELETE'
          ? { method: endpoint.method }
          : json({ name: '権限なし', permissions: ['RoleManagement'] }, endpoint.method),
      );
      if (endpoint.auth.permission !== 'InquiryHandling') {
        expect(response.status).toBe(403);
      }
    }
  });

  it('separates SuperAdmin content and administration access', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.superAdmin);
    const content = await request(app, cookie, `/tenants/${TENANT_SAMPLE_KOBO}/organizations`);
    expect(content.status).toBe(403);
    const tenants = await request(app, cookie, '/admin/tenants');
    expect(tenants.status).toBe(200);
    const suspend = await request(
      app,
      cookie,
      `/admin/tenants/${TENANT_OTHER}/status`,
      json({ status: 'suspended' }, 'PUT'),
    );
    expect(suspend.status).toBe(200);
    const resume = await request(
      app,
      cookie,
      `/admin/tenants/${TENANT_OTHER}/status`,
      json({ status: 'active' }, 'PUT'),
    );
    expect(resume.status).toBe(200);
  });

  it('uses one sign-in error for unknown and wrong credentials', async () => {
    const { app } = await createFixtureApp();
    const wrong = await app.request(api('/session'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: SIGN_IN_EMAIL.owner, password: 'wrong' }),
    });
    const unknown = await app.request(api('/session'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'unknown@example.com', password: FIXTURE_PASSWORD }),
    });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(await wrong.json()).toEqual(await unknown.json());
  });

  it('rejects suspended users and invalidates their sessions', async () => {
    const { app, db } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.staff);
    db.prepare("UPDATE users SET status = 'suspended' WHERE id = ?").run(USER_STAFF);
    const newSignIn = await app.request(api('/session'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: SIGN_IN_EMAIL.staff, password: FIXTURE_PASSWORD }),
    });
    expect(newSignIn.status).toBe(401);
    const existing = await request(app, cookie, '/session');
    expect(existing.status).toBe(401);
  });

  it('rejects sessions after tenant suspension', async () => {
    const { app, db } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    db.prepare("UPDATE tenants SET status = 'suspended' WHERE id = ?").run(TENANT_SAMPLE_KOBO);
    const newSignIn = await app.request(api('/session'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: SIGN_IN_EMAIL.owner, password: FIXTURE_PASSWORD }),
    });
    expect(newSignIn.status).toBe(401);
    const existing = await request(app, cookie, '/session');
    expect(existing.status).toBe(401);
  });

  it('returns only viewable organizations and their descendants', async () => {
    const { app } = await createFixtureApp();
    const staff = await signIn(app, SIGN_IN_EMAIL.staff);
    const response = await request(app, staff, `/tenants/${TENANT_SAMPLE_KOBO}/organizations`);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { organizations: { id: string }[] };
    expect(body.organizations.map(({ id }) => id)).toEqual([ORG_PRODUCTION, ORG_DEVELOPMENT]);
  });

  it('keeps audit records append-only', async () => {
    const { app, db } = await createFixtureApp();
    const owner = await signIn(app, SIGN_IN_EMAIL.owner);
    const before = await request(app, owner, `/tenants/${TENANT_SAMPLE_KOBO}/audit-logs`);
    expect(before.status).toBe(200);
    const body = (await before.json()) as { auditLogs: { id: string }[] };
    expect(body.auditLogs.length).toBeGreaterThan(0);
    const id = body.auditLogs[0]?.id ?? '';
    expect(id).not.toBe('');
    expect(() => db.prepare('UPDATE audit_logs SET action = ? WHERE id = ?').run('changed', id)).toThrow();
    expect(() => db.prepare('DELETE FROM audit_logs WHERE id = ?').run(id)).toThrow();
    const after = await request(app, owner, `/tenants/${TENANT_SAMPLE_KOBO}/audit-logs`);
    const afterBody = (await after.json()) as { auditLogs: { id: string }[] };
    expect(afterBody.auditLogs.map(({ id: value }) => value)).toContain(id);
  });
});
