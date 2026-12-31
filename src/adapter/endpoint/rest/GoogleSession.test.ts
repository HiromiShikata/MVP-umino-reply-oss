import { describe, expect, it } from 'vitest';
import { createFixtureApp, ROLE_STAFF, signIn, TENANT_SAMPLE_KOBO } from './testing/AppFixture';

const googleRequest = (app: Parameters<typeof signIn>[0], idToken: string) =>
  app.request('/api/v1/session/google', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });

describe('Google sign-in', () => {
  it.each([
    ['without configured client', null, null],
    ['with configured client', 'test-client', 'test-client'],
  ])('returns the configured auth client %s', async (_name, googleClientId, expected) => {
    const { app } = await createFixtureApp({ googleClientId: googleClientId as unknown as string });
    const response = await app.request('/api/v1/auth/config');
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ googleClientId: expected });
  });

  it('rejects an invalid token without a cookie', async () => {
    const { app } = await createFixtureApp();
    const response = await googleRequest(app, 'invalid');
    expect(response.status).toBe(401);
    expect(response.headers.get('set-cookie')).toBeNull();
    await expect(response.json()).resolves.toMatchObject({ error: { code: 'invalid_credentials' } });
  });

  it('signs in an existing active user', async () => {
    const { app } = await createFixtureApp({
      googleIdTokenVerifier: { verify: async () => ({ email: 'owner@example.com' }) },
    });
    const response = await googleRequest(app, 'valid');
    expect(response.status).toBe(200);
    expect(response.headers.get('set-cookie')).toContain('sample-kobo_reply_session=');
    await expect(response.json()).resolves.toMatchObject({ user: { email: 'owner@example.com' } });
  });

  it('refuses an unknown email without creating a user', async () => {
    const { app, db } = await createFixtureApp({
      googleIdTokenVerifier: { verify: async () => ({ email: 'unknown@example.com' }) },
    });
    const response = await googleRequest(app, 'valid');
    expect(response.status).toBe(401);
    expect(db.prepare('SELECT COUNT(*) AS count FROM users WHERE email = ?').get('unknown@example.com')).toMatchObject({
      count: 0,
    });
  });

  it('accepts a pending invitation for the verifier email', async () => {
    const fixture = await createFixtureApp({
      googleIdTokenVerifier: { verify: async () => ({ email: 'new.member@example.com' }) },
    });
    const ownerCookie = await signIn(fixture.app, 'owner@example.com');
    await fixture.app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/invitations`, {
      method: 'POST',
      headers: { cookie: ownerCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'new.member@example.com', roleId: ROLE_STAFF }),
    });
    const response = await googleRequest(fixture.app, 'valid');
    expect(response.status).toBe(200);
    expect(fixture.db.prepare('SELECT role_id FROM users WHERE email = ?').get('new.member@example.com')).toMatchObject(
      { role_id: ROLE_STAFF },
    );
  });

  it('refuses a suspended user', async () => {
    const { app, db } = await createFixtureApp({
      googleIdTokenVerifier: { verify: async () => ({ email: 'owner@example.com' }) },
    });
    db.prepare("UPDATE users SET status = 'suspended' WHERE email = ?").run('owner@example.com');
    expect((await googleRequest(app, 'valid')).status).toBe(401);
  });
});
