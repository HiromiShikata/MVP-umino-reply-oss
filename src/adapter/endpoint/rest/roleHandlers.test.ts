import { describe, expect, it } from 'vitest';
import { createFixtureApp, SIGN_IN_EMAIL, signIn, TENANT_OTHER, TENANT_SAMPLE_KOBO } from './testing/AppFixture';

describe('role handlers', () => {
  it('reads and updates a custom role, and refuses fixed-role mutation', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const created = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/roles`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: '編集者', permissions: ['InquiryHandling'] }),
    });
    expect(created.status).toBe(201);
    const role = ((await created.json()) as { role: { id: string } }).role;
    expect(
      (await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/roles/${role.id}`, { headers: { cookie } })).status,
    ).toBe(200);
    expect(
      (
        await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/roles/${role.id}`, {
          method: 'PUT',
          headers: { cookie, 'content-type': 'application/json' },
          body: JSON.stringify({ name: '編集者2', permissions: ['InquiryHandling'] }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/roles/role-owner-sample-kobo`, {
          method: 'DELETE',
          headers: { cookie },
        })
      ).status,
    ).toBe(409);
  });

  it('refuses permissions the actor does not hold and isolates another tenant', async () => {
    const { app } = await createFixtureApp();
    const staff = await signIn(app, SIGN_IN_EMAIL.staff);
    const other = await signIn(app, SIGN_IN_EMAIL.otherOwner);
    const denied = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/roles`, {
      method: 'POST',
      headers: { cookie: staff, 'content-type': 'application/json' },
      body: JSON.stringify({ name: '権限外', permissions: ['RoleManagement'] }),
    });
    expect(denied.status).toBe(403);
    expect(
      (
        await app.request(`/api/v1/tenants/${TENANT_OTHER}/roles/role-owner-sample-kobo`, {
          headers: { cookie: other },
        })
      ).status,
    ).toBe(404);
  });
});
