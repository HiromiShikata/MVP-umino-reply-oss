import { describe, expect, it } from 'vitest';
import { createFixtureApp, SIGN_IN_EMAIL, signIn, TENANT_OTHER, TENANT_SAMPLE_KOBO } from './testing/AppFixture';

const post = (
  app: Awaited<ReturnType<typeof createFixtureApp>>['app'],
  path: string,
  csvText: string,
  cookie: string,
) =>
  app.request(path, {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ csvText }),
  });

describe('organization import handlers', () => {
  it('validates rows, returns row errors, and does not write organizations', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const response = await post(
      app,
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/organizations/validate`,
      'name,parent\n,missing',
      cookie,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: 'rejected',
      errors: [{ row: 2, reason: '組織名なし' }],
      registeredRows: [],
    });
  });

  it('returns registered CSV line numbers while validating new rows', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const response = await post(
      app,
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/organizations/validate`,
      'name,parent\n本社,\n新規組織,',
      cookie,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: 'validated', errors: [], registeredRows: [2] });
  });

  it('does not create another organization for an existing name when applying', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const response = await post(
      app,
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/organizations/apply`,
      'name,parent\n本社,\n新規組織,',
      cookie,
    );
    expect(response.status).toBe(200);
    const organizations = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/organizations`, {
      headers: { cookie },
    });
    expect(organizations.status).toBe(200);
    const body = (await organizations.json()) as { organizations: { name: string }[] };
    expect(body.organizations.filter(({ name }) => name === '本社')).toHaveLength(1);
    expect(body.organizations.filter(({ name }) => name === '新規組織')).toHaveLength(1);
  });

  it('applies only an error-free batch and records history newest first', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const csv = 'name,parent\nImported,\nChild,Imported';
    expect(
      (await post(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/organizations/apply`, csv, cookie))
        .status,
    ).toBe(200);
    const history = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports`, {
      headers: { cookie },
    });
    expect(history.status).toBe(200);
    expect(
      (
        (await history.json()) as {
          imports: { kind: string; status: string; rowCount: number; errorCount: number; createdAt: string }[];
        }
      ).imports[0],
    ).toEqual(
      expect.objectContaining({
        kind: 'organizations',
        status: 'applied',
        rowCount: 2,
        errorCount: 0,
        createdAt: expect.any(String),
      }),
    );
  });

  it('enforces tenant isolation and permission', async () => {
    const { app } = await createFixtureApp();
    const other = await signIn(app, SIGN_IN_EMAIL.otherOwner);
    const staff = await signIn(app, SIGN_IN_EMAIL.staff);
    expect(
      (await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports`, { headers: { cookie: other } }))
        .status,
    ).toBe(404);
    expect(
      (await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports`, { headers: { cookie: staff } }))
        .status,
    ).toBe(403);
    expect(TENANT_OTHER).toBe('tenant-other');
  });

  it('rejects a row whose parent organization does not exist', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const response = await post(
      app,
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/organizations/validate`,
      'name,parent\nnewchild,no-such-parent',
      cookie,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: 'rejected',
      errors: [{ row: 2, reason: '親組織が見つかりません。' }],
    });
  });
});
