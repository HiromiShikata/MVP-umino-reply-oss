import { describe, expect, it } from 'vitest';
import { createFixtureApp, SIGN_IN_EMAIL, signIn } from './testing/AppFixture';

const POOL = '/api/v1/admin/phone-number-pool';
const body = JSON.stringify({
  phoneNumber: '+815000000001',
  providerNumberId: 'PN-1',
  assignableFrom: '2027-01-01T00:00:00.000Z',
});

describe('criterion 6: only the operator can register and list the pool', () => {
  it('refuses a tenant owner on both the register and the list API', async () => {
    const { app } = await createFixtureApp({ phoneNumberPoolEnabled: true });
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const listed = await app.request(POOL, { headers: { cookie } });
    const registered = await app.request(POOL, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body,
    });
    expect(listed.status).toBe(403);
    expect(registered.status).toBe(403);
  });
  it('lets the operator register a number and then list it', async () => {
    const { app } = await createFixtureApp({ phoneNumberPoolEnabled: true });
    const cookie = await signIn(app, SIGN_IN_EMAIL.superAdmin);
    const registered = await app.request(POOL, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body,
    });
    expect(registered.status).toBe(201);
    const listed = await app.request(POOL, { headers: { cookie } });
    expect(listed.status).toBe(200);
    const json = (await listed.json()) as { phoneNumbers: { phoneNumber: string; assignedTenantId: string | null }[] };
    expect(json.phoneNumbers.map((n) => n.phoneNumber)).toEqual(['+815000000001']);
    expect(json.phoneNumbers[0]?.assignedTenantId).toBeNull();
  });
});

describe('criterion 7: with the flag off, the pool API is absent and nothing else changes', () => {
  it('returns not_found for the pool API when the flag is off', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.superAdmin);
    expect((await app.request(POOL, { headers: { cookie } })).status).toBe(404);
    expect(
      (await app.request(POOL, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body }))
        .status,
    ).toBe(404);
  });
});
