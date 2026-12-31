import { describe, expect, it } from 'vitest';
import { createFixtureApp, FIXTURE_PASSWORD, SIGN_IN_EMAIL, signIn } from './testing/AppFixture';

const updateAccount = (app: Awaited<ReturnType<typeof createFixtureApp>>['app'], body: unknown, cookie?: string) =>
  app.request('/api/v1/account', {
    method: 'PUT',
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });

describe('PUT /api/v1/account', () => {
  it("updates the signed-in user's name and normalized email", async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);

    const response = await updateAccount(
      app,
      { displayName: '  Updated Owner  ', email: '  New.Owner@Example.COM  ' },
      cookie,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      user: { displayName: 'Updated Owner', email: 'new.owner@example.com' },
    });
    expect(
      (
        await app.request('/api/v1/session', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: 'new.owner@example.com', password: FIXTURE_PASSWORD }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await app.request('/api/v1/session', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: SIGN_IN_EMAIL.owner, password: FIXTURE_PASSWORD }),
        })
      ).status,
    ).toBe(401);
  });

  it('rejects an email already used by another user without changing the account', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);

    const response = await updateAccount(app, { displayName: 'Changed', email: SIGN_IN_EMAIL.staff }, cookie);

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: 'conflict' } });
    const account = await app.request('/api/v1/account', { headers: { cookie } });
    expect(account.status).toBe(200);
    expect(await account.json()).toMatchObject({
      user: { displayName: 'オーナー', email: SIGN_IN_EMAIL.owner },
    });
  });

  it.each([
    [{ displayName: '', email: 'valid@example.com' }],
    [{ displayName: 'Valid Name', email: 'malformed-email' }],
  ])('rejects invalid input: %j', async (body) => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);

    const response = await updateAccount(app, body, cookie);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'invalid_input' } });
  });

  it('requires a session', async () => {
    const { app } = await createFixtureApp();

    const response = await updateAccount(app, { displayName: 'Updated', email: 'updated@example.com' });

    expect(response.status).toBe(401);
  });

  it('records a successful account.update audit log', async () => {
    const { app, db } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);

    const response = await updateAccount(app, { displayName: 'Updated', email: 'updated@example.com' }, cookie);

    expect(response.status).toBe(200);
    expect(db.prepare("SELECT action FROM audit_logs WHERE action = 'account.update'").get()).toMatchObject({
      action: 'account.update',
    });
  });
});
