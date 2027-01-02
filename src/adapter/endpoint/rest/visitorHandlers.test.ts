import { describe, expect, it } from 'vitest';
import { TENANT_SAMPLE_KOBO } from './testing/AppFixture';
import {
  ALLOWED_PARENT,
  createVisitorFixture,
  OTHER_PARENT,
  OTHER_SITE_CODE,
  parseEvents,
  WIDGET_SITE_CODE,
  YES_ANSWER,
} from './testing/VisitorFixture';

const widgetRead = (app: Awaited<ReturnType<typeof createVisitorFixture>>['app'], siteCode: string, parent?: string) =>
  app.request(`/api/v1/visitor/widgets/${siteCode}`, { headers: parent ? { 'x-parent-origin': parent } : {} });

const ask = (
  app: Awaited<ReturnType<typeof createVisitorFixture>>['app'],
  question: string,
  parent: string | null = ALLOWED_PARENT,
  ip = '203.0.113.1',
) =>
  app.request(`/api/v1/visitor/widgets/${WIDGET_SITE_CODE}/inquiries`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': ip,
      ...(parent === null ? {} : { 'x-parent-origin': parent }),
    },
    body: JSON.stringify({ question }),
  });

const started = async (response: Response) => {
  const events = parseEvents(await response.text());
  const first = events.find((event) => event.event === 'inquiry');
  if (first === undefined) {
    throw new Error('no inquiry event');
  }
  return first.data as { inquiryId: string; visitorToken: string };
};

describe('visitor widget read', () => {
  it.each([
    { name: 'an allowed parent origin', siteCode: WIDGET_SITE_CODE, parent: ALLOWED_PARENT, status: 200 },
    {
      name: 'a parent origin the widget does not allow',
      siteCode: WIDGET_SITE_CODE,
      parent: OTHER_PARENT,
      status: 403,
    },
    { name: 'no parent origin', siteCode: WIDGET_SITE_CODE, parent: undefined, status: 403 },
    { name: 'an unknown site code', siteCode: 'no-such-site', parent: ALLOWED_PARENT, status: 404 },
  ])('answers $status for $name', async ({ siteCode, parent, status }) => {
    const { app } = await createVisitorFixture();
    expect((await widgetRead(app, siteCode, parent)).status).toBe(status);
  });

  it('shows the bot name, company and first greeting of the tenant of the site', async () => {
    const { app } = await createVisitorFixture();
    const body = (await (await widgetRead(app, WIDGET_SITE_CODE, ALLOWED_PARENT)).json()) as Record<string, unknown>;
    expect(body).toEqual({
      siteCode: WIDGET_SITE_CODE,
      botName: 'Stellar Dune Reply',
      companyName: '株式会社星砂ラボ',
      firstGreeting: 'ご質問をどうぞ。',
      acceptingState: 'accepting',
    });
  });

  it('answers not found for a site whose tenant is suspended', async () => {
    const { app, db } = await createVisitorFixture();
    db.exec("UPDATE tenants SET status = 'suspended' WHERE id = 'tenant-sample-kobo'");
    expect((await widgetRead(app, WIDGET_SITE_CODE, ALLOWED_PARENT)).status).toBe(404);
  });
});

describe('visitor inquiry create', () => {
  it('streams the answer with its cited titles and stores the reply', async () => {
    const { app, db } = await createVisitorFixture();
    const response = await ask(app, '代表取締役は誰ですか。');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    const events = parseEvents(await response.text());
    expect(events.map((event) => event.event)).toEqual(['inquiry', 'answer-delta', 'answer-finished']);
    const finished = events[2]?.data as {
      message: { body: string; citedKnowledgeTitles: string[] };
      handedOff: boolean;
    };
    expect(finished.message.body).toBe('山田花子です。');
    expect(finished.message.citedKnowledgeTitles).toEqual(['代表者']);
    expect(finished.handedOff).toBe(false);
    expect((db.prepare('SELECT COUNT(*) AS n FROM answer_usage_records').get() as { n: number }).n).toBe(1);
  });

  it('stores only a hash of the visitor token', async () => {
    const { app, db } = await createVisitorFixture();
    const { inquiryId, visitorToken } = await started(await ask(app, '代表者は？'));
    const row = db.prepare('SELECT visitor_token_hash FROM inquiries WHERE id = ?').get(inquiryId) as {
      visitor_token_hash: string;
    };
    expect(row.visitor_token_hash).not.toBe(visitorToken);
    expect(row.visitor_token_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('refuses a question that is blank, with 400', async () => {
    const { app } = await createVisitorFixture();
    expect((await ask(app, '   ')).status).toBe(400);
  });

  it('refuses a question from a parent origin the widget does not allow, with 403, and no inquiry is made', async () => {
    const { app, db } = await createVisitorFixture();
    expect((await ask(app, '代表者は？', OTHER_PARENT)).status).toBe(403);
    expect((db.prepare('SELECT COUNT(*) AS n FROM inquiries').get() as { n: number }).n).toBe(0);
  });

  it("does not reach another tenant's site code with this site's parent origin", async () => {
    const { app } = await createVisitorFixture();
    const response = await app.request(`/api/v1/visitor/widgets/${OTHER_SITE_CODE}`, {
      headers: { 'x-parent-origin': ALLOWED_PARENT },
    });
    expect(response.status).toBe(403);
  });

  it('answers 429 after the tenth request from one source in a minute, and accepts another source', async () => {
    const { app } = await createVisitorFixture();
    const statuses: number[] = [];
    for (let index = 0; index < 11; index += 1) {
      statuses.push((await ask(app, '代表者は？', ALLOWED_PARENT, '198.51.100.7')).status);
    }
    expect(statuses.slice(0, 10).every((status) => status === 200)).toBe(true);
    expect(statuses[10]).toBe(429);
    expect((await ask(app, '代表者は？', ALLOWED_PARENT, '198.51.100.8')).status).toBe(200);
  });
});

describe('visitor conversation', () => {
  it('reads the conversation with its visitor token, and refuses a wrong token as not found', async () => {
    const { app } = await createVisitorFixture();
    const { inquiryId, visitorToken } = await started(await ask(app, '代表者は？'));
    const read = (token: string | null) =>
      app.request(`/api/v1/visitor/inquiries/${inquiryId}`, {
        headers: { 'x-parent-origin': ALLOWED_PARENT, ...(token === null ? {} : { 'x-visitor-token': token }) },
      });
    const ok = await read(visitorToken);
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as { messages: unknown[] }).messages).toHaveLength(2);
    expect((await read('wrong-token')).status).toBe(404);
    expect((await read(null)).status).toBe(404);
  });

  it('shows a staff reply in the conversation', async () => {
    const { app, db } = await createVisitorFixture();
    const { inquiryId, visitorToken } = await started(await ask(app, '代表者は？'));
    db.prepare(
      "INSERT INTO inquiry_messages (id, inquiry_id, sender, body, created_at) VALUES (?, ?, 'staff', ?, ?)",
    ).run('staff-1', inquiryId, '担当の山田です。', '2026-12-28T01:00:00.000Z');
    const body = (await (
      await app.request(`/api/v1/visitor/inquiries/${inquiryId}`, {
        headers: { 'x-parent-origin': ALLOWED_PARENT, 'x-visitor-token': visitorToken },
      })
    ).json()) as { messages: Array<{ sender: string; body: string }> };
    expect(body.messages.at(-1)).toMatchObject({ sender: 'staff', body: '担当の山田です。' });
  });

  it('continues the conversation: the earlier turns are given to the engine', async () => {
    const { app, requests } = await createVisitorFixture();
    const { inquiryId, visitorToken } = await started(await ask(app, '代表者は？'));
    const response = await app.request(`/api/v1/visitor/inquiries/${inquiryId}/messages`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-parent-origin': ALLOWED_PARENT,
        'cf-connecting-ip': '203.0.113.9',
      },
      body: JSON.stringify({ visitorToken, question: 'もう一度お願いします。' }),
    });
    expect(response.status).toBe(200);
    expect(requests.at(-1)?.conversation.map((turn) => turn.sender)).toEqual(['visitor', 'ai']);
    expect(requests.at(-1)?.question).toBe('もう一度お願いします。');
  });

  it('answers 404 to a follow-up without the token of the inquiry', async () => {
    const { app } = await createVisitorFixture();
    const { inquiryId } = await started(await ask(app, '代表者は？'));
    const response = await app.request(`/api/v1/visitor/inquiries/${inquiryId}/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-parent-origin': ALLOWED_PARENT },
      body: JSON.stringify({ visitorToken: 'not-the-token', question: 'x' }),
    });
    expect(response.status).toBe(404);
  });
});

describe('visitor handoff', () => {
  it('answers 400 when no e-mail address or phone number is given', async () => {
    const { app } = await createVisitorFixture();
    const { inquiryId, visitorToken } = await started(await ask(app, '代表者は？'));
    const response = await app.request(`/api/v1/visitor/inquiries/${inquiryId}/handoff`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-parent-origin': ALLOWED_PARENT },
      body: JSON.stringify({ visitorToken, contactName: '山田', contact: null }),
    });
    expect(response.status).toBe(400);
  });

  it('stores the contact, marks the inquiry as handed off and answers 204', async () => {
    const { app, db } = await createVisitorFixture();
    const { inquiryId, visitorToken } = await started(await ask(app, '代表者は？'));
    const response = await app.request(`/api/v1/visitor/inquiries/${inquiryId}/handoff`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-parent-origin': ALLOWED_PARENT },
      body: JSON.stringify({
        visitorToken,
        contactName: '山田',
        contact: 'yamada@example.test',
      }),
    });
    expect(response.status).toBe(204);
    const row = db
      .prepare('SELECT status, contact_name, contact_email FROM inquiry_handoffs WHERE inquiry_id = ?')
      .get(inquiryId);
    expect(row).toMatchObject({ status: 'waiting', contact_name: '山田', contact_email: 'yamada@example.test' });
    expect((db.prepare('SELECT status FROM inquiries WHERE id = ?').get(inquiryId) as { status: string }).status).toBe(
      'handoff',
    );
  });
});

describe('visitor handoff notification', () => {
  it('notifies the staff once with the tenant and the inquiry after the handoff is stored', async () => {
    const notified: Array<{ tenantId: string; inquiryId: string }> = [];
    const { app, db } = await createVisitorFixture(YES_ANSWER, 10, {
      notify: async (handoff) => {
        notified.push(handoff);
      },
    });
    const { inquiryId, visitorToken } = await started(await ask(app, '代表者は？'));
    const response = await app.request(`/api/v1/visitor/inquiries/${inquiryId}/handoff`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-parent-origin': ALLOWED_PARENT },
      body: JSON.stringify({
        visitorToken,
        contactName: null,
        contact: 'yamada@example.test',
      }),
    });
    expect(response.status).toBe(204);
    const stored = db.prepare('SELECT status FROM inquiry_handoffs WHERE inquiry_id = ?').get(inquiryId);
    expect(stored).toMatchObject({ status: 'waiting' });
    expect(notified).toEqual([{ tenantId: TENANT_SAMPLE_KOBO, inquiryId }]);
  });

  it('does not notify when the handoff is refused', async () => {
    const notified: Array<{ tenantId: string; inquiryId: string }> = [];
    const { app } = await createVisitorFixture(YES_ANSWER, 10, {
      notify: async (handoff) => {
        notified.push(handoff);
      },
    });
    const { inquiryId } = await started(await ask(app, '代表者は？'));
    const response = await app.request(`/api/v1/visitor/inquiries/${inquiryId}/handoff`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-parent-origin': ALLOWED_PARENT },
      body: JSON.stringify({
        visitorToken: 'wrong-token',
        contactName: null,
        contact: 'a@example.test',
      }),
    });
    expect(response.status).toBe(404);
    expect(notified).toEqual([]);
  });
});

describe('visitor answer from the documents', () => {
  it('hands off with the exact sentence when the engine finds no document', async () => {
    const { app } = await createVisitorFixture([
      { kind: 'verdict', verdict: { answered: false, handoff: true, knowledgeDocumentIds: [] } },
      { kind: 'completed', usage: { inputTokens: 100, outputTokens: 0 } },
    ]);
    const events = parseEvents(await (await ask(app, '海外に拠点はありますか。')).text());
    const finished = events.at(-1)?.data as { message: { body: string }; handedOff: boolean };
    expect(finished.message.body).toBe(
      'こちらではお答えできないため、担当者からご連絡します。メールアドレスか電話番号をお聞かせください。',
    );
    expect(finished.handedOff).toBe(true);
  });

  it('streams only the fixed contact sentence when the engine hands off', async () => {
    const { app, db } = await createVisitorFixture([
      { kind: 'verdict', verdict: { answered: false, handoff: true, knowledgeDocumentIds: [] } },
      { kind: 'answer-delta', text: '部分的な回答です。' },
      { kind: 'completed', usage: { inputTokens: 100, outputTokens: 10 } },
    ]);

    const events = parseEvents(await (await ask(app, '文書にない質問です。')).text());
    const fixedContactSentence =
      'こちらではお答えできないため、担当者からご連絡します。メールアドレスか電話番号をお聞かせください。';
    expect(events.map((event) => event.event)).toEqual(['inquiry', 'answer-delta', 'answer-finished']);
    expect(
      events
        .filter((event) => event.event === 'answer-delta')
        .map((event) => (event.data as { text: string }).text)
        .join(''),
    ).toBe(fixedContactSentence);
    const finished = events.at(-1)?.data as { message: { body: string }; handedOff: boolean };
    expect(finished.message.body).toBe(fixedContactSentence);
    expect(finished.handedOff).toBe(true);
    const stored = db.prepare("SELECT body FROM inquiry_messages WHERE sender = 'ai'").all() as Array<{ body: string }>;
    expect(stored).toEqual([{ body: fixedContactSentence }]);
  });

  it('never gives a document of another tenant as a citation', async () => {
    const { app } = await createVisitorFixture([
      { kind: 'verdict', verdict: { answered: true, handoff: false, knowledgeDocumentIds: ['O01'] } },
      { kind: 'completed', usage: { inputTokens: 100, outputTokens: 10 } },
    ]);
    const events = parseEvents(await (await ask(app, '別の情報は？')).text());
    const finished = events.at(-1)?.data as { message: { body: string; citedKnowledgeTitles: string[] } };
    expect(finished.message.citedKnowledgeTitles).toEqual([]);
    expect(finished.message.body).toBe(
      'こちらではお答えできないため、担当者からご連絡します。メールアドレスか電話番号をお聞かせください。',
    );
  });

  it('never gives a draft document as a citation', async () => {
    const { app } = await createVisitorFixture([
      { kind: 'verdict', verdict: { answered: true, handoff: false, knowledgeDocumentIds: ['K99'] } },
      { kind: 'completed', usage: { inputTokens: 100, outputTokens: 10 } },
    ]);
    const events = parseEvents(await (await ask(app, '下書きは？')).text());
    const finished = events.at(-1)?.data as { message: { body: string } };
    expect(finished.message.body).toBe(
      'こちらではお答えできないため、担当者からご連絡します。メールアドレスか電話番号をお聞かせください。',
    );
  });
});
