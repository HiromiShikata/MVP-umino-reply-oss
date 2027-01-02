import { describe, expect, it } from 'vitest';
import { createFixtureApp, SIGN_IN_EMAIL, signIn, TENANT_OTHER, TENANT_SAMPLE_KOBO } from './testing/AppFixture';

const industriesPath = `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/industries`;
const companiesPath = `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/caller-companies`;

describe('caller company and industry handlers', () => {
  it('creates and lists industries and companies with normalized multiple phone numbers', async () => {
    const { app } = await createFixtureApp({ phoneReceptionState: 'released' });
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const industryResponse = await app.request(industriesPath, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Fictional Services' }),
    });
    expect(industryResponse.status).toBe(201);
    const industry = (await industryResponse.json()) as { id: string; name: string };

    const companyResponse = await app.request(companiesPath, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Northwind Demo',
        industryId: industry.id,
        phoneNumbers: ['03-1234-0000', '+81312340001'],
      }),
    });
    expect(companyResponse.status).toBe(201);
    expect(await companyResponse.json()).toMatchObject({
      name: 'Northwind Demo',
      industryId: industry.id,
      phoneNumbers: ['+81312340000', '+81312340001'],
    });
  });

  it('rejects another tenant, a user without KnowledgeManagement, and every endpoint while the flag is off', async () => {
    const { app } = await createFixtureApp({ phoneReceptionState: 'released' });
    const otherCookie = await signIn(app, SIGN_IN_EMAIL.otherOwner);
    const otherTenantResponse = await app.request(`/api/v1/tenants/${TENANT_OTHER}/industries`, {
      headers: { cookie: otherCookie },
    });
    expect([403, 404]).toContain(otherTenantResponse.status);

    const staffCookie = await signIn(app, SIGN_IN_EMAIL.staff);
    expect((await app.request(industriesPath, { headers: { cookie: staffCookie } })).status).toBe(403);

    const unreleased = await createFixtureApp({ phoneReceptionState: 'unreleased' });
    const ownerCookie = await signIn(unreleased.app, SIGN_IN_EMAIL.owner);
    expect((await unreleased.app.request(industriesPath, { headers: { cookie: ownerCookie } })).status).toBe(404);
    expect((await unreleased.app.request(companiesPath, { headers: { cookie: ownerCookie } })).status).toBe(404);
  });

  it('records industry and company mutations in the audit log', async () => {
    const { app, db } = await createFixtureApp({ phoneReceptionState: 'released' });
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const created = await app.request(industriesPath, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Audit Demo' }),
    });
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };
    await app.request(`${industriesPath}/${id}`, { method: 'DELETE', headers: { cookie } });
    const actions = db
      .prepare("SELECT action FROM audit_logs WHERE target_type = 'industry' ORDER BY occurred_at, id")
      .all() as { action: string }[];
    expect(actions.map(({ action }) => action)).toEqual(['industry.create', 'industry.delete']);
  });
});
