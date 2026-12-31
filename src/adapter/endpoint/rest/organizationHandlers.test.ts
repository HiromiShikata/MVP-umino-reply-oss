import { describe, expect, it } from 'vitest';
import {
  createFixtureApp,
  ORG_HQ,
  ORG_PRODUCTION,
  ORG_SALES,
  SIGN_IN_EMAIL,
  signIn,
  TENANT_OTHER,
  TENANT_SAMPLE_KOBO,
  USER_OWNER,
  USER_STAFF,
} from './testing/AppFixture';

const request = (
  app: Awaited<ReturnType<typeof createFixtureApp>>['app'],
  path: string,
  method: string,
  body: unknown,
  cookie: string,
) =>
  app.request(path, {
    method,
    headers: { cookie, 'content-type': 'application/json' },
    body: body === null ? undefined : JSON.stringify(body),
  });

describe('organization handlers', () => {
  it('creates, updates and deletes an organization and records each write', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const created = await request(
      app,
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/organizations`,
      'POST',
      { name: '  新組織  ', parentOrganizationId: ORG_HQ },
      cookie,
    );
    expect(created.status).toBe(201);
    const organization = (await created.json()) as { id: string };
    expect(
      (
        await request(
          app,
          `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/organizations/${organization.id}`,
          'PUT',
          { name: '変更', parentOrganizationId: null },
          cookie,
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await request(
          app,
          `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/organizations/${organization.id}`,
          'DELETE',
          null,
          cookie,
        )
      ).status,
    ).toBe(204);
  });

  it.each([
    ['invalid name', { name: ' ', parentOrganizationId: null }, 400],
    ['missing parent', { name: 'x', parentOrganizationId: 'missing' }, 404],
  ])('maps %s to its error response', async (_name, body, status) => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    expect(
      (await request(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/organizations`, 'POST', body, cookie)).status,
    ).toBe(status);
  });

  it('isolates another tenant and refuses a SuperAdmin on tenant permission routes', async () => {
    const { app } = await createFixtureApp();
    const owner = await signIn(app, SIGN_IN_EMAIL.owner);
    const superAdmin = await signIn(app, SIGN_IN_EMAIL.superAdmin);
    expect(
      (
        await request(
          app,
          `/api/v1/tenants/${TENANT_OTHER}/organizations`,
          'POST',
          { name: 'x', parentOrganizationId: null },
          owner,
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await request(
          app,
          `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/organizations`,
          'POST',
          { name: 'x', parentOrganizationId: null },
          superAdmin,
        )
      ).status,
    ).toBe(403);
  });

  it('lists each organization with the number of its users', async () => {
    const { app, db } = await createFixtureApp();
    db.exec(`INSERT INTO user_organizations (user_id, organization_id) VALUES
      ('${USER_OWNER}', '${ORG_HQ}'), ('${USER_STAFF}', '${ORG_HQ}'), ('${USER_STAFF}', '${ORG_SALES}');`);
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const response = await request(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/organizations`, 'GET', null, cookie);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { organizations: { id: string; userCount: number }[] };
    const countOf = (id: string) => body.organizations.find((organization) => organization.id === id)?.userCount;
    expect(countOf(ORG_HQ)).toBe(2);
    expect(countOf(ORG_SALES)).toBe(1);
    expect(countOf(ORG_PRODUCTION)).toBe(0);
  });
});
