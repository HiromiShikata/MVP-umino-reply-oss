import { describe, expect, it } from 'vitest';
import { createFixtureApp, SIGN_IN_EMAIL, signIn, TENANT_SAMPLE_KOBO } from './testing/AppFixture';

describe('organization import audit log', () => {
  it('records validation results with the acting owner', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const csvText = '組織名,上位の組織\n取込の組織,\n,取込の組織\n';
    const response = await app.request(
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/organizations/validate`,
      {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ csvText }),
      },
    );
    expect(response.status).toBe(200);
    const valid = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/organizations/validate`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ csvText: '組織名,上位の組織\n有効な組織,\n子組織,有効な組織\n' }),
    });
    expect(valid.status).toBe(200);

    const logs = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/audit-logs`, { headers: { cookie } });
    expect(logs.status).toBe(200);
    const body = (await logs.json()) as {
      auditLogs: { action: string; result: string; actorName: string | null }[];
    };
    expect(body.auditLogs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: 'directoryImport.organizations.validate',
          result: 'failure',
          actorName: expect.any(String),
        }),
        expect.objectContaining({
          action: 'directoryImport.organizations.validate',
          result: 'success',
          actorName: expect.any(String),
        }),
      ]),
    );
  });
});
