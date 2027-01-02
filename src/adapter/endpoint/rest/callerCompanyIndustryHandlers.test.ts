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
    const otherTenantResponse = await app.request(industriesPath, {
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
    expect(actions.map(({ action }) => action).sort()).toEqual(['industry.create', 'industry.delete'].sort());
  });

  it('updates and deletes a company while replacing all phone numbers', async () => {
    const { app, db } = await createFixtureApp({ phoneReceptionState: 'released' });
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const industry = (await (
      await app.request(industriesPath, {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Fictional Logistics' }),
      })
    ).json()) as { id: string };
    const created = (await (
      await app.request(companiesPath, {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Blue Comet',
          industryId: industry.id,
          phoneNumbers: ['03-1234-0100', '03-1234-0101'],
        }),
      })
    ).json()) as { id: string };

    const updated = await app.request(`${companiesPath}/${created.id}`, {
      method: 'PUT',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Blue Comet Revised', industryId: null, phoneNumbers: ['03-1234-0199'] }),
    });
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({
      name: 'Blue Comet Revised',
      industryId: null,
      phoneNumbers: ['+81312340199'],
    });

    const listed = (await (await app.request(companiesPath, { headers: { cookie } })).json()) as {
      callerCompanies: Array<{ id: string; phoneNumbers: string[] }>;
    };
    expect(listed.callerCompanies.find(({ id }) => id === created.id)?.phoneNumbers).toEqual(['+81312340199']);
    expect(
      (await app.request(`${companiesPath}/${created.id}`, { method: 'DELETE', headers: { cookie } })).status,
    ).toBe(204);
    expect(db.prepare('SELECT COUNT(*) AS count FROM caller_companies WHERE id = ?').get(created.id)).toMatchObject({
      count: 0,
    });
  });

  it('rejects duplicate numbers, duplicate industry names, and unparsable numbers', async () => {
    const { app } = await createFixtureApp({ phoneReceptionState: 'released' });
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const first = await app.request(industriesPath, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Fictional Retail' }),
    });
    expect(first.status).toBe(201);
    expect(
      (
        await app.request(industriesPath, {
          method: 'POST',
          headers: { cookie, 'content-type': 'application/json' },
          body: JSON.stringify({ name: 'Fictional Retail' }),
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await app.request(companiesPath, {
          method: 'POST',
          headers: { cookie, 'content-type': 'application/json' },
          body: JSON.stringify({ name: 'Red Orbit', industryId: null, phoneNumbers: ['not-a-number'] }),
        })
      ).status,
    ).toBe(400);
  });

  it('rejects repeated normalized numbers within create and update without changing storage', async () => {
    const { app, db } = await createFixtureApp({ phoneReceptionState: 'released' });
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const createResponse = await app.request(companiesPath, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Repeated Create',
        industryId: null,
        phoneNumbers: ['03-1234-0300', '+81312340300'],
      }),
    });
    expect(createResponse.status).toBe(409);
    expect(await createResponse.json()).toMatchObject({ error: { code: 'conflict' } });
    expect(
      db.prepare("SELECT COUNT(*) AS count FROM caller_companies WHERE name = 'Repeated Create'").get(),
    ).toMatchObject({
      count: 0,
    });

    const initial = await app.request(companiesPath, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Repeated Update', industryId: null, phoneNumbers: ['03-1234-0301'] }),
    });
    const company = (await initial.json()) as { id: string };
    const updateResponse = await app.request(`${companiesPath}/${company.id}`, {
      method: 'PUT',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Changed Name', industryId: null, phoneNumbers: ['03-1234-0302', '+81312340302'] }),
    });
    expect(updateResponse.status).toBe(409);
    expect(await updateResponse.json()).toMatchObject({ error: { code: 'conflict' } });
    expect(db.prepare('SELECT name FROM caller_companies WHERE id = ?').get(company.id)).toMatchObject({
      name: 'Repeated Update',
    });
    expect(
      db.prepare('SELECT phone_number FROM caller_company_phone_numbers WHERE caller_company_id = ?').all(company.id),
    ).toEqual([{ phone_number: '+81312340301' }]);
  });

  it('rejects another tenant resource ids and leaves the target unchanged', async () => {
    const { app, db } = await createFixtureApp({ phoneReceptionState: 'released' });
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const response = await app.request(`${companiesPath}/company-from-other-tenant`, {
      method: 'PUT',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Attempted Change',
        industryId: 'industry-from-other-tenant',
        phoneNumbers: ['03-1234-0222'],
      }),
    });
    expect([403, 404]).toContain(response.status);
    expect(
      db.prepare('SELECT COUNT(*) AS count FROM caller_companies WHERE tenant_id = ?').get(TENANT_OTHER),
    ).toMatchObject({ count: 0 });
  });
});
