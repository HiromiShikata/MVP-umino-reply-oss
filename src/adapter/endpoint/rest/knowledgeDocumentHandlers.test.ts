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
});
