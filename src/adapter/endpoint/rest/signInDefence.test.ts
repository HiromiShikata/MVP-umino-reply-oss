import { describe, expect, it } from 'vitest';
import type { PasswordHasherPort } from '../../../domain/usecase/adapter-interface/PasswordHasherPort';
import { webCryptoPasswordHasher } from '../../crypto/WebCryptoPasswordHasher';
import { webCryptoRuntime } from '../../crypto/WebCryptoRuntime';
import { nodeSqliteClient } from '../../repository/sqlite/NodeSqliteClient';
import { type AppOptions, createApp } from './createApp';
import { createFixtureDatabase, FIXTURE_HASH_ITERATIONS, FIXTURE_PASSWORD, SIGN_IN_EMAIL } from './testing/AppFixture';
import { createInMemoryRecordingFileStore } from './testing/InMemoryRecordingFileStore';

const requestSignIn = (app: ReturnType<typeof createApp>, email: string, password: string, address = '192.0.2.1') =>
  app.request('/api/v1/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'CF-Connecting-IP': address },
    body: JSON.stringify({ email, password }),
  });

const createControlledRuntime = (initialTime = '2026-12-28T00:00:00.000Z') => {
  let currentTime = initialTime;
  const runtime = webCryptoRuntime(() => new Date(currentTime));
  return {
    runtime,
    advanceMinutes(minutes: number) {
      currentTime = new Date(Date.parse(currentTime) + minutes * 60 * 1000).toISOString();
    },
  };
};

const createTestApp = async (overrides: Partial<AppOptions> = {}) => {
  const { db } = await createFixtureDatabase();
  const runtime = overrides.runtime ?? webCryptoRuntime();
  const passwordHasher = overrides.passwordHasher ?? webCryptoPasswordHasher(FIXTURE_HASH_ITERATIONS);
  return {
    app: createApp({
      sql: nodeSqliteClient(db),
      runtime,
      passwordHasher,
      secureCookies: false,
      recordings: createInMemoryRecordingFileStore(),
      publicBaseUrl: 'https://reply.example.test',
      inquiryServiceState: 'released',
    }),
    db,
  };
};

describe('sign-in defence', () => {
  it('verifies an unknown email, wrong password, and suspended user exactly once', async () => {
    const verifier = webCryptoPasswordHasher(FIXTURE_HASH_ITERATIONS);
    let verifyCount = 0;
    const passwordHasher: PasswordHasherPort = {
      hash: verifier.hash,
      async verify(password, passwordHash) {
        verifyCount += 1;
        return verifier.verify(password, passwordHash);
      },
    };
    const { app, db } = await createTestApp({ passwordHasher });
    db.prepare("UPDATE users SET status = 'suspended' WHERE email = ?").run(SIGN_IN_EMAIL.staff);
    await requestSignIn(app, 'nobody@example.test', FIXTURE_PASSWORD);
    await requestSignIn(app, SIGN_IN_EMAIL.owner, 'wrong-password-x');
    await requestSignIn(app, SIGN_IN_EMAIL.staff, FIXTURE_PASSWORD);
    expect(verifyCount).toBe(3);
  });

  it('ends every other session after a password change and preserves the changing session', async () => {
    const { app } = await createTestApp();
    const signIn = async (email: string, password = FIXTURE_PASSWORD) => {
      const response = await requestSignIn(app, email, password);
      return response.headers.get('set-cookie')?.split(';')[0] as string;
    };
    const changingSession = await signIn(SIGN_IN_EMAIL.owner);
    const otherOwnerSession = await signIn(SIGN_IN_EMAIL.owner);
    const otherUserSession = await signIn(SIGN_IN_EMAIL.staff);
    const changed = await app.request('/api/v1/account/password', {
      method: 'POST',
      headers: { cookie: changingSession, 'content-type': 'application/json' },
      body: JSON.stringify({ currentPassword: FIXTURE_PASSWORD, newPassword: 'changed-password' }),
    });
    expect(changed.status).toBe(204);
    expect((await app.request('/api/v1/session', { headers: { cookie: changingSession } })).status).toBe(200);
    expect((await app.request('/api/v1/session', { headers: { cookie: otherOwnerSession } })).status).toBe(401);
    expect((await app.request('/api/v1/session', { headers: { cookie: otherUserSession } })).status).toBe(200);
  });

  it('limits five failures for one email and address until the window expires', async () => {
    const { runtime, advanceMinutes } = createControlledRuntime();
    const { app } = await createTestApp({ runtime });
    for (let failure = 0; failure < 5; failure += 1) {
      expect((await requestSignIn(app, SIGN_IN_EMAIL.owner, 'wrong-password-x', '192.0.2.1')).status).toBe(401);
    }
    const blocked = await requestSignIn(app, SIGN_IN_EMAIL.owner, FIXTURE_PASSWORD, '192.0.2.1');
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toMatchObject({ error: { code: 'too_many_requests' } });
    expect((await requestSignIn(app, SIGN_IN_EMAIL.owner, FIXTURE_PASSWORD, '192.0.2.2')).status).toBe(200);
    advanceMinutes(15);
    expect((await requestSignIn(app, SIGN_IN_EMAIL.owner, FIXTURE_PASSWORD, '192.0.2.1')).status).toBe(200);
  });

  it('limits thirty failures for one email across all addresses and resets after success', async () => {
    const { runtime } = createControlledRuntime();
    const { app } = await createTestApp({ runtime });
    for (let failure = 0; failure < 4; failure += 1) {
      expect((await requestSignIn(app, SIGN_IN_EMAIL.owner, 'wrong-password-x', '198.51.100.1')).status).toBe(401);
    }
    expect((await requestSignIn(app, SIGN_IN_EMAIL.owner, FIXTURE_PASSWORD, '198.51.100.1')).status).toBe(200);
    for (let failure = 0; failure < 30; failure += 1) {
      expect(
        (await requestSignIn(app, 'unknown@example.test', 'wrong-password-x', `198.51.100.${failure + 1}`)).status,
      ).toBe(401);
    }
    const blocked = await requestSignIn(app, 'unknown@example.test', FIXTURE_PASSWORD, '203.0.113.1');
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toMatchObject({ error: { code: 'too_many_requests' } });
    expect((await requestSignIn(app, '  OWNER@EXAMPLE.COM  ', FIXTURE_PASSWORD, '203.0.113.2')).status).toBe(200);
  });

  it('does not count refused requests', async () => {
    const { runtime } = createControlledRuntime();
    const { app } = await createTestApp({ runtime });
    for (let failure = 0; failure < 5; failure += 1) {
      const response = await app.request('/api/v1/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '192.0.2.3' },
        body: '{',
      });
      expect(response.status).toBe(400);
    }
    expect((await requestSignIn(app, SIGN_IN_EMAIL.owner, FIXTURE_PASSWORD, '192.0.2.3')).status).toBe(200);
  });
});
