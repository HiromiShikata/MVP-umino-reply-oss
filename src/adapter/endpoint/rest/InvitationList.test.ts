import { describe, expect, it } from 'vitest';
import {
  createFixtureApp,
  FIXTURE_PASSWORD,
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

const createInvitation = async (app: Parameters<typeof signIn>[0], cookie: string, email: string) => {
  const response = await requestJson(
    app,
    'POST',
    `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/invitations`,
    { email, roleId: ROLE_STAFF },
    cookie,
  );
  expect(response.status).toBe(201);
  return response.json() as Promise<{ invitation: { id: string; email: string; roleId: string; expiresAt: string } }>;
};

const invitationToken = (mailBody: string) => /\/invitations\/([^\s/]+)/.exec(mailBody)?.[1] ?? '';

describe('invitation list', () => {
  it('lists pending unexpired invitations with role names in expiry order', async () => {
    const fixture = await createFixtureApp();
    const cookie = await signIn(fixture.app, 'owner@example.com');
    const first = await createInvitation(fixture.app, cookie, 'first.invitee@example.com');
    const second = await createInvitation(fixture.app, cookie, 'second.invitee@example.com');
    fixture.db
      .prepare('UPDATE invitations SET expires_at = ? WHERE id = ?')
      .run('2027-01-02T00:00:02.000Z', first.invitation.id);
    fixture.db
      .prepare('UPDATE invitations SET expires_at = ? WHERE id = ?')
      .run('2027-01-02T00:00:01.000Z', second.invitation.id);

    const response = await fixture.app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/invitations`, {
      headers: { cookie },
    });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      invitations: [
        {
          id: second.invitation.id,
          email: 'second.invitee@example.com',
          roleId: ROLE_STAFF,
          roleName: '担当者',
          expiresAt: '2027-01-02T00:00:01.000Z',
          status: 'pending',
        },
        {
          id: first.invitation.id,
          email: 'first.invitee@example.com',
          roleId: ROLE_STAFF,
          roleName: '担当者',
          expiresAt: '2027-01-02T00:00:02.000Z',
          status: 'pending',
        },
      ],
    });
  });

  it('keeps expired invitations and omits accepted invitations', async () => {
    const fixture = await createFixtureApp();
    const cookie = await signIn(fixture.app, 'owner@example.com');
    const accepted = await createInvitation(fixture.app, cookie, 'accepted.invitee@example.com');
    const acceptedToken = invitationToken(fixture.mail.sent[0]?.body ?? '');
    const acceptedResponse = await requestJson(fixture.app, 'POST', `/api/v1/invitations/${acceptedToken}/accept`, {
      displayName: 'Accepted',
      password: FIXTURE_PASSWORD,
    });
    expect(acceptedResponse.status).toBe(200);
    expect(accepted.invitation.email).toBe('accepted.invitee@example.com');

    const expiredFixture = await createFixtureApp({ nowIso: '2027-01-02T00:00:00.000Z' });
    const expiredCookie = await signIn(expiredFixture.app, 'owner@example.com');
    const expired = await createInvitation(expiredFixture.app, expiredCookie, 'expired.invitee@example.com');
    const response = await expiredFixture.app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/invitations`, {
      headers: { cookie: expiredCookie },
    });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      invitations: [
        {
          id: expired.invitation.id,
          email: 'expired.invitee@example.com',
          roleId: ROLE_STAFF,
          roleName: '担当者',
          expiresAt: '2027-01-02T00:00:00.000Z',
          status: 'expired',
        },
      ],
    });
  });

  it('forbids a staff actor without UserOrganizationManagement', async () => {
    const fixture = await createFixtureApp();
    const cookie = await signIn(fixture.app, 'staff@example.com');
    const response = await fixture.app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/invitations`, {
      headers: { cookie },
    });
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({ error: { code: 'forbidden' } });
  });

  it('returns not_found for another tenant', async () => {
    const fixture = await createFixtureApp();
    const cookie = await signIn(fixture.app, 'owner@example.com');
    const response = await fixture.app.request(`/api/v1/tenants/${TENANT_OTHER}/invitations`, { headers: { cookie } });
    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toMatchObject({ error: { code: 'not_found' } });
  });

  it('requires a session', async () => {
    const fixture = await createFixtureApp();
    const response = await fixture.app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/invitations`);
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({ error: { code: 'unauthenticated' } });
  });
});
