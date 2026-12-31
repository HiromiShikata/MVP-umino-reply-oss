import { describe, expect, it } from 'vitest';
import { createFixtureApp, SIGN_IN_EMAIL, signIn, TENANT_SAMPLE_KOBO, USER_STAFF } from './testing/AppFixture';

describe('role and user permission integration', () => {
  it('assigns the created permission set and enforces it in session and endpoints', async () => {
    const { app } = await createFixtureApp();
    const ownerCookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const created = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/roles`, {
      method: 'POST',
      headers: { cookie: ownerCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: '問い合わせ担当', permissions: ['InquiryHandling'] }),
    });
    expect(created.status).toBe(201);
    const roleId = ((await created.json()) as { role: { id: string } }).role.id;

    const assigned = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/users/${USER_STAFF}`, {
      method: 'PUT',
      headers: { cookie: ownerCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ roleId, status: 'active', organizationIds: [], viewableOrganizationIds: [] }),
    });
    expect(assigned.status).toBe(200);

    const staffCookie = await signIn(app, SIGN_IN_EMAIL.staff);
    const session = await app.request('/api/v1/session', { headers: { cookie: staffCookie } });
    expect(session.status).toBe(200);
    expect(((await session.json()) as { user: { permissions: string[] } }).user.permissions).toEqual([
      'InquiryHandling',
    ]);
    expect(
      (await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries`, { headers: { cookie: staffCookie } }))
        .status,
    ).toBe(200);
    expect(
      (
        await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/knowledge-documents`, {
          headers: { cookie: staffCookie },
        })
      ).status,
    ).toBe(403);
  });
});
