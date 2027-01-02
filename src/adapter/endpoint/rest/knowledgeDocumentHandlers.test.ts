import { describe, expect, it } from 'vitest';
import {
  createFixtureApp,
  ORG_PRODUCTION,
  SIGN_IN_EMAIL,
  signIn,
  TENANT_OTHER,
  TENANT_SAMPLE_KOBO,
} from './testing/AppFixture';

const base = `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/knowledge-documents`;

const createDocument = async (
  app: Awaited<ReturnType<typeof createFixtureApp>>['app'],
  cookie: string,
  title: string,
  organizationId: string | null,
) =>
  app.request(base, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ title, body: '本文', organizationId, sourceUrl: 'https://sample-kobo.example.com/' }),
  });

describe('knowledge document handlers', () => {
  it('creates a draft, lists it, publishes and unpublishes it', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);

    const created = await createDocument(app, cookie, '会社名と本店の所在地', null);
    expect(created.status).toBe(201);
    const document = (await created.json()) as { id: string; status: string; title: string; sourceUrl: string | null };
    expect(document).toMatchObject({
      title: '会社名と本店の所在地',
      status: 'draft',
      sourceUrl: 'https://sample-kobo.example.com/',
    });

    const listed = (await (await app.request(base, { headers: { cookie } })).json()) as {
      knowledgeDocuments: { id: string }[];
    };
    expect(listed.knowledgeDocuments.map(({ id }) => id)).toContain(document.id);

    const published = await app.request(`${base}/${document.id}/publish`, { method: 'POST', headers: { cookie } });
    expect(((await published.json()) as { status: string }).status).toBe('published');

    const unpublished = await app.request(`${base}/${document.id}/unpublish`, { method: 'POST', headers: { cookie } });
    expect(((await unpublished.json()) as { status: string }).status).toBe('draft');
  });

  it('updates title, body and organization of a document', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const created = (await (await createDocument(app, cookie, '旧', null)).json()) as { id: string };

    const updated = await app.request(`${base}/${created.id}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ title: '新', body: '新しい本文', organizationId: ORG_PRODUCTION, sourceUrl: null }),
    });

    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({ title: '新', body: '新しい本文', organizationId: ORG_PRODUCTION });
  });

  it('rejects an empty title with invalid_input', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);

    const response = await createDocument(app, cookie, '   ', null);

    expect(response.status).toBe(400);
  });

  it('refuses a user without the knowledge management permission', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.staff);

    const response = await app.request(base, { headers: { cookie } });

    expect(response.status).toBe(403);
  });

  it("answers another tenant's owner with not found", async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.otherOwner);

    const response = await app.request(base, { headers: { cookie } });

    expect(response.status).toBe(404);
    expect(TENANT_OTHER).not.toBe(TENANT_SAMPLE_KOBO);
  });

  it('creates and reads back each answer audience kind, while an omitted update keeps the current audience', async () => {
    const { app, db } = await createFixtureApp({ phoneReceptionState: 'released' });
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const industryResponse = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/industries`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Fictional Audience Industry' }),
    });
    expect(industryResponse.status).toBe(201);
    const industry = (await industryResponse.json()) as { id: string };
    const companyResponse = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/caller-companies`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Fictional Audience Company',
        industryId: industry.id,
        phoneNumbers: ['03-1234-0300'],
      }),
    });
    expect(companyResponse.status).toBe(201);
    const company = (await companyResponse.json()) as { id: string };
    const audiences = [
      { kind: 'everyone' },
      { kind: 'caller_companies', callerCompanyIds: [company.id] },
      { kind: 'industries', industryIds: [industry.id], answersToClaimedIndustry: false },
    ];
    for (const [index, answerAudience] of audiences.entries()) {
      const created = await app.request(base, {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({
          title: `Audience ${index}`,
          body: 'Fictional answer',
          organizationId: null,
          sourceUrl: null,
          answerAudience,
        }),
      });
      expect(created.status).toBe(201);
      const document = (await created.json()) as { id: string; answerAudience?: unknown };
      expect(document.answerAudience).toEqual(answerAudience);
      const listed = (await (await app.request(base, { headers: { cookie } })).json()) as {
        knowledgeDocuments: Array<{ id: string; answerAudience?: unknown }>;
      };
      expect(listed.knowledgeDocuments.find(({ id }) => id === document.id)?.answerAudience).toEqual(answerAudience);
      const omitted = await app.request(`${base}/${document.id}`, {
        method: 'PUT',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({
          title: `Audience ${index} revised`,
          body: 'Fictional answer revised',
          organizationId: null,
          sourceUrl: null,
        }),
      });
      expect(omitted.status).toBe(200);
      expect(((await omitted.json()) as { answerAudience?: unknown }).answerAudience).toEqual(answerAudience);
    }
    expect(
      db.prepare("SELECT COUNT(*) AS count FROM audit_logs WHERE action = 'knowledge.audience.change'").get(),
    ).toMatchObject({ count: 2 });
  });

  it('rejects an empty or cross-tenant limited audience without changing the document', async () => {
    const { app } = await createFixtureApp({ phoneReceptionState: 'released' });
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const created = (await (await createDocument(app, cookie, 'Audience validation', null)).json()) as { id: string };
    for (const answerAudience of [
      { kind: 'caller_companies', callerCompanyIds: [] },
      { kind: 'industries', industryIds: ['industry-from-other-tenant'], answersToClaimedIndustry: false },
    ]) {
      const response = await app.request(`${base}/${created.id}`, {
        method: 'PUT',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({
          title: 'Audience validation',
          body: 'Fictional answer',
          organizationId: null,
          sourceUrl: null,
          answerAudience,
        }),
      });
      expect(response.status).toBe(400);
    }
    const readBack = await app.request(`${base}/${created.id}`, { headers: { cookie } });
    expect(((await readBack.json()) as { title: string }).title).toBe('Audience validation');
  });

  it('ignores answerAudience writes while phone reception is unreleased', async () => {
    const { app } = await createFixtureApp({ phoneReceptionState: 'unreleased' });
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const created = await createDocument(app, cookie, 'Flag off audience', null);
    expect(created.status).toBe(201);
    expect(((await created.json()) as { answerAudience?: unknown }).answerAudience).toEqual({ kind: 'everyone' });
  });
});
