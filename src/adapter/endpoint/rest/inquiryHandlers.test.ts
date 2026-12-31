import { describe, expect, it } from 'vitest';
import {
  createFixtureApp,
  ORG_DEVELOPMENT,
  ORG_PRODUCTION,
  ORG_SALES,
  SIGN_IN_EMAIL,
  signIn,
  TENANT_OTHER,
  TENANT_SAMPLE_KOBO,
  USER_STAFF,
} from './testing/AppFixture';

const json = (value: unknown) => JSON.stringify(value);
const request = (
  app: Awaited<ReturnType<typeof createFixtureApp>>['app'],
  path: string,
  method = 'GET',
  cookie?: string,
  body?: unknown,
) =>
  app.request(path, {
    method,
    headers: { ...(cookie ? { cookie } : {}), 'content-type': 'application/json' },
    ...(body === undefined || method === 'GET' || method === 'HEAD' ? {} : { body: json(body) }),
  });

type FixtureDatabase = Awaited<ReturnType<typeof createFixtureApp>>['db'];
type UnauthorizedResponse = { error: { code: string } };
type InquiryListItem = {
  id: string;
  status: string;
  question: string;
  organizationName: string | null;
  assignee: unknown;
};
type InquiryListResponse = { total: number; inquiries: InquiryListItem[] };
type InquiryDetailResponse = {
  inquiry: { question: string };
  messages: { id: string; citedKnowledgeDocuments: { title: string }[] }[];
  call: { hasRecording: boolean };
  handoff: { reason: string };
};
type ReplyResponse = { message: { sender: string }; mailed: boolean };
const readJson = async <T>(response: Response): Promise<T> => (await response.json()) as T;

const insertInquiry = (
  db: FixtureDatabase,
  input: {
    id: string;
    tenantId?: string;
    organizationId?: string | null;
    channel?: 'web' | 'phone';
    status?: string;
    createdAt?: string;
  },
) => {
  const tenantId = input.tenantId ?? TENANT_SAMPLE_KOBO;
  const channel = input.channel ?? 'web';
  const endpointId = `${input.id}-endpoint`;
  if (channel === 'web')
    db.prepare(
      "INSERT INTO web_widgets (id, tenant_id, site_code, allowed_origins_json, accepting_state) VALUES (?, ?, ?, ?, 'accepting')",
    ).run(endpointId, tenantId, `${input.id}.test`, '[]');
  else
    db.prepare(
      'INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance) VALUES (?, ?, ?, ?, ?)',
    ).run(endpointId, tenantId, `090${input.id}`, '{}', '案内');
  db.prepare(
    'INSERT INTO inquiries (id, tenant_id, organization_id, channel, web_widget_id, phone_line_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(
    input.id,
    tenantId,
    input.organizationId ?? null,
    channel,
    channel === 'web' ? endpointId : null,
    channel === 'phone' ? endpointId : null,
    input.status ?? 'open',
    input.createdAt ?? '2026-12-28T00:00:00.000Z',
  );
};
const insertMessage = (
  db: FixtureDatabase,
  id: string,
  inquiryId: string,
  sender: string,
  body: string,
  createdAt: string,
) =>
  db
    .prepare('INSERT INTO inquiry_messages (id, inquiry_id, sender, body, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(id, inquiryId, sender, body, createdAt);

const allPaths = (id = 'inquiry-1') => [
  `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries`,
  `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/${id}`,
  `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/${id}/messages`,
  `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/${id}/handoff`,
  `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/${id}/assignee`,
  `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/${id}/messages/message-1/error-reports`,
  `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/${id}`,
];

describe('inquiry HTTP acceptance', () => {
  it('returns unauthenticated for every inquiry endpoint', async () => {
    const { app } = await createFixtureApp();
    const methods = ['GET', 'GET', 'POST', 'PUT', 'PUT', 'POST', 'DELETE'];
    for (const [index, path] of allPaths().entries()) {
      const response = await request(
        app,
        path,
        methods[index],
        undefined,
        index === 2
          ? { body: 'x' }
          : index === 3
            ? { status: 'accepted' }
            : index === 4
              ? { assigneeUserId: null }
              : index === 5
                ? { reason: 'x' }
                : undefined,
      );
      expect(response.status).toBe(401);
      expect((await readJson<UnauthorizedResponse>(response)).error.code).toBe('unauthenticated');
    }
  });

  it('enforces tenant and SuperAdmin boundaries on all endpoints', async () => {
    const { app, db } = await createFixtureApp();
    insertInquiry(db, { id: 'inquiry-1', organizationId: ORG_PRODUCTION });
    for (const email of [SIGN_IN_EMAIL.owner, SIGN_IN_EMAIL.staff]) {
      const cookie = await signIn(app, email);
      expect((await request(app, `/api/v1/tenants/${TENANT_OTHER}/inquiries`, 'GET', cookie)).status).toBe(404);
    }
    const superCookie = await signIn(app, SIGN_IN_EMAIL.superAdmin);
    const methods = ['GET', 'GET', 'POST', 'PUT', 'PUT', 'POST', 'DELETE'];
    for (const [index, path] of allPaths().entries())
      expect((await request(app, path, methods[index], superCookie, {})).status).toBe(403);
    insertInquiry(db, { id: 'other-inquiry', tenantId: TENANT_OTHER });
    expect(
      (
        await request(
          app,
          `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/other-inquiry`,
          'GET',
          await signIn(app, SIGN_IN_EMAIL.owner),
        )
      ).status,
    ).toBe(404);
  }, 15000);

  it('lists inquiries with deterministic summaries, filters, pagination, and derived status', async () => {
    const { app, db } = await createFixtureApp();
    const cases = [
      ['i-open', ORG_PRODUCTION, 'web', 'open', '2026-12-28T00:00:01.000Z'],
      ['i-phone', ORG_DEVELOPMENT, 'phone', 'answered', '2026-12-28T00:00:02.000Z'],
      ['i-sales', ORG_SALES, 'web', 'handoff', '2026-12-28T00:00:03.000Z'],
      ['i-null', null, 'web', 'closed', '2026-12-28T00:00:04.000Z'],
    ] as const;
    for (const [id, organizationId, channel, status, createdAt] of cases) {
      insertInquiry(db, { id, organizationId, channel, status, createdAt });
      insertMessage(db, `${id}-visitor`, id, 'visitor', `${id} 50%`, `${createdAt.slice(0, -5)}.100Z`);
    }
    db.prepare(
      "INSERT INTO inquiry_handoffs (id, inquiry_id, reason, status) VALUES ('handoff-open', 'i-open', 'need staff', 'waiting')",
    ).run();
    db.prepare(
      "INSERT INTO inquiry_handoffs (id, inquiry_id, reason, status) VALUES ('handoff-sales', 'i-sales', 'sales reason', 'accepted')",
    ).run();
    const owner = await signIn(app, SIGN_IN_EMAIL.owner);
    const staff = await signIn(app, SIGN_IN_EMAIL.staff);
    const ownerBody = await readJson<InquiryListResponse>(
      await request(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries?q=50%25&limit=2&offset=0`, 'GET', owner),
    );
    expect(ownerBody.total).toBe(4);
    expect(ownerBody.inquiries[0]).toMatchObject({
      id: 'i-null',
      status: 'done',
      question: 'i-null 50%',
      organizationName: null,
      assignee: null,
    });
    expect(
      (
        await readJson<InquiryListResponse>(
          await request(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries?status=todo`, 'GET', owner),
        )
      ).inquiries.map((x) => x.id),
    ).toEqual(['i-open']);
    expect(
      (
        await readJson<InquiryListResponse>(
          await request(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries?channel=phone`, 'GET', owner),
        )
      ).inquiries.map((x) => x.id),
    ).toEqual(['i-phone']);
    expect(
      (
        await readJson<InquiryListResponse>(
          await request(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries?q=sales`, 'GET', staff),
        )
      ).inquiries,
    ).toEqual([]);
    for (const query of ['limit=0', 'limit=101', 'limit=abc', 'offset=-1', 'status=unknown', 'channel=email'])
      expect(
        (await request(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries?${query}`, 'GET', owner)).status,
      ).toBe(400);
  });

  it('uses the first caller transcript question for phone inquiry titles and falls back without consent', async () => {
    const { app, db } = await createFixtureApp();
    insertInquiry(db, { id: 'phone-with-transcript', channel: 'phone', createdAt: '2026-12-28T00:00:00.000Z' });
    insertInquiry(db, { id: 'phone-without-transcript', channel: 'phone', createdAt: '2026-12-28T00:00:01.000Z' });
    insertInquiry(db, { id: 'phone-without-caller-segment', channel: 'phone', createdAt: '2026-12-28T00:00:02.000Z' });
    db.prepare(
      "INSERT INTO inquiry_calls (id, inquiry_id, started_at, ended_at, recording_consent, transcript_consent) VALUES ('phone-with-transcript', 'phone-with-transcript', ?, ?, 1, 1), ('phone-without-transcript', 'phone-without-transcript', ?, ?, 1, 0), ('phone-without-caller-segment', 'phone-without-caller-segment', ?, ?, 1, 1)",
    ).run(
      '2026-12-28T00:00:00.000Z',
      '2026-12-28T00:01:00.000Z',
      '2026-12-28T00:00:01.000Z',
      '2026-12-28T00:01:01.000Z',
      '2026-12-28T00:00:02.000Z',
      '2026-12-28T00:01:02.000Z',
    );
    db.prepare(
      "INSERT INTO inquiry_call_transcript_segments (id, inquiry_call_id, start_offset_ms, text, speaker) VALUES ('question', 'phone-with-transcript', 0, '最初の電話の質問', 'visitor'), ('answer', 'phone-with-transcript', 1, '回答', 'ai')",
    ).run();

    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries?channel=phone`, {
      headers: { cookie: await signIn(app, SIGN_IN_EMAIL.owner) },
    });
    const body = await readJson<InquiryListResponse & { inquiries: Array<InquiryListItem & { channel: string }> }>(
      response,
    );

    expect(body.inquiries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'phone-with-transcript', question: '最初の電話の質問' }),
        expect.objectContaining({ id: 'phone-without-transcript', question: '電話のお問い合わせ' }),
        expect.objectContaining({ id: 'phone-without-caller-segment', question: '電話のお問い合わせ' }),
      ]),
    );
  });

  it('restricts staff to viewable organizations and protects every write', async () => {
    const { app, db } = await createFixtureApp();
    insertInquiry(db, { id: 'sales', organizationId: ORG_SALES });
    insertMessage(db, 'sales-message', 'sales', 'visitor', 'sales question', '2026-12-28T00:00:01.000Z');
    const cookie = await signIn(app, SIGN_IN_EMAIL.staff);
    expect(
      (
        await readJson<InquiryListResponse>(
          await request(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries`, 'GET', cookie),
        )
      ).inquiries,
    ).toEqual([]);
    for (const [method, suffix, body] of [
      ['GET', '', undefined],
      ['POST', '/messages', { body: 'x' }],
      ['PUT', '/handoff', { status: 'accepted' }],
      ['PUT', '/assignee', { assigneeUserId: USER_STAFF }],
      ['POST', '/messages/sales-message/error-reports', { reason: 'x' }],
    ] as const)
      expect(
        (await request(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/sales${suffix}`, method, cookie, body))
          .status,
      ).toBe(404);
  }, 15000);

  it('returns detail messages, handoff and call data and validates unknown ids', async () => {
    const { app, db } = await createFixtureApp();
    insertInquiry(db, { id: 'detail', organizationId: ORG_PRODUCTION });
    insertMessage(db, 'ai', 'detail', 'ai', 'answer', '2026-12-28T00:00:02.000Z');
    insertMessage(db, 'visitor', 'detail', 'visitor', 'question', '2026-12-28T00:00:01.000Z');
    db.prepare(
      "INSERT INTO knowledge_documents (id, tenant_id, title, body, status, updated_at) VALUES ('doc-1', ?, 'A title', 'body', 'published', ?), ('doc-2', ?, 'B title', 'body', 'draft', ?)",
    ).run(TENANT_SAMPLE_KOBO, '2026-12-28T00:00:00.000Z', TENANT_SAMPLE_KOBO, '2026-12-28T00:00:00.000Z');
    db.prepare("INSERT INTO inquiry_message_knowledge_documents VALUES ('ai', 'doc-2'), ('ai', 'doc-1')").run();
    db.prepare(
      "INSERT INTO inquiry_handoffs (id, inquiry_id, reason, contact_email, status) VALUES ('h', 'detail', 'reason', 'v@example.test', 'waiting')",
    ).run();
    db.prepare(
      "INSERT INTO inquiry_calls (id, inquiry_id, started_at, ended_at, recording_consent, transcript_consent, recording_storage_key) VALUES ('call', 'detail', ?, NULL, 1, 0, 'recording-key')",
    ).run('2026-12-28T00:00:03.000Z');
    const body = await readJson<InquiryDetailResponse>(
      await request(
        app,
        `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/detail`,
        'GET',
        await signIn(app, SIGN_IN_EMAIL.owner),
      ),
    );
    const secondMessage = body.messages[1];
    expect(secondMessage).toBeDefined();
    if (secondMessage === undefined) throw new Error('Expected a second message');
    expect(body.inquiry.question).toBe('question');
    expect(body.messages.map((x) => x.id)).toEqual(['visitor', 'ai']);
    expect(secondMessage.citedKnowledgeDocuments.map((x) => x.title)).toEqual(['A title', 'B title']);
    expect(body.call).toMatchObject({ hasRecording: true });
    expect(body.handoff.reason).toBe('reason');
    expect(
      (
        await request(
          app,
          `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/nope`,
          'GET',
          await signIn(app, SIGN_IN_EMAIL.owner),
        )
      ).status,
    ).toBe(404);
  });

  it('replies, mails when contact exists, audits, and validates body length', async () => {
    const { app, db } = await createFixtureApp();
    insertInquiry(db, { id: 'reply', organizationId: ORG_PRODUCTION, status: 'answered' });
    db.prepare(
      "INSERT INTO inquiry_handoffs (id, inquiry_id, reason, contact_email, status) VALUES ('h', 'reply', 'r', 'visitor@example.test', 'waiting')",
    ).run();
    const cookie = await signIn(app, SIGN_IN_EMAIL.staff);
    const response = await request(
      app,
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/reply/messages`,
      'POST',
      cookie,
      {
        body: 'hello',
      },
    );
    const body = await readJson<ReplyResponse>(response);
    expect(response.status).toBe(201);
    expect(body.message.sender).toBe('staff');
    expect(body.mailed).toBe(true);
    expect(db.prepare('SELECT kind, to_address FROM mail_outbox').get()).toMatchObject({
      kind: 'visitorReply',
      to_address: 'visitor@example.test',
    });
    expect(db.prepare("SELECT action FROM audit_logs WHERE action = 'inquiry.reply'").get()).toBeDefined();
    for (const value of ['', '   ', 'x'.repeat(2001)])
      expect(
        (
          await request(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/reply/messages`, 'POST', cookie, {
            body: value,
          })
        ).status,
      ).toBe(400);
    expect(
      (
        await request(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/reply/messages`, 'POST', cookie, {
          body: 'x'.repeat(2000),
        })
      ).status,
    ).toBe(201);
  });

  it('updates handoff and assignee, reports errors, and deletes with permission', async () => {
    const { app, db } = await createFixtureApp();
    insertInquiry(db, { id: 'mutate', organizationId: ORG_PRODUCTION });
    db.prepare(
      "INSERT INTO inquiry_handoffs (id, inquiry_id, reason, status) VALUES ('h', 'mutate', 'reason', 'waiting')",
    ).run();
    insertMessage(db, 'ai', 'mutate', 'ai', 'answer', '2026-12-28T00:00:01.000Z');
    db.prepare("INSERT INTO knowledge_documents VALUES ('doc', ?, NULL, 'Doc', 'body', NULL, 'published', ?)").run(
      TENANT_SAMPLE_KOBO,
      '2026-12-28T00:00:00.000Z',
    );
    db.prepare("INSERT INTO inquiry_message_knowledge_documents VALUES ('ai', 'doc')").run();
    const staff = await signIn(app, SIGN_IN_EMAIL.staff);
    expect(
      (
        await request(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/mutate/handoff`, 'PUT', staff, {
          status: 'accepted',
        })
      ).status,
    ).toBe(204);
    expect(
      (
        await request(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/mutate/assignee`, 'PUT', staff, {
          assigneeUserId: USER_STAFF,
        })
      ).status,
    ).toBe(204);
    expect(
      (
        await request(
          app,
          `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/mutate/messages/ai/error-reports`,
          'POST',
          staff,
          { reason: '誤りです' },
        )
      ).status,
    ).toBe(204);
    expect(db.prepare("SELECT status FROM knowledge_documents WHERE id='doc'").get()).toEqual({ status: 'draft' });
    expect((await request(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/mutate`, 'DELETE', staff)).status).toBe(
      403,
    );
    expect(
      (
        await request(
          app,
          `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/mutate`,
          'DELETE',
          await signIn(app, SIGN_IN_EMAIL.owner),
        )
      ).status,
    ).toBe(204);
    expect(db.prepare("SELECT id FROM inquiries WHERE id='mutate'").get()).toBeUndefined();
  });
});
