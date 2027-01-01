import { describe, expect, it, vi } from 'vitest';
import { ALLOWED_PARENT, createVisitorFixture, parseEvents, WIDGET_SITE_CODE } from './testing/VisitorFixture';

const handoffEvents = [
  { kind: 'verdict', verdict: { answered: false, handoff: true, knowledgeDocumentIds: [] } },
  { kind: 'completed', usage: { inputTokens: 100, outputTokens: 0 } },
] as const;

const answeredEvents = [
  { kind: 'verdict', verdict: { answered: true, handoff: false, knowledgeDocumentIds: ['K03'] } },
  { kind: 'answer-delta', text: '回答です。' },
  { kind: 'completed', usage: { inputTokens: 100, outputTokens: 10 } },
] as const;

const ask = (app: Awaited<ReturnType<typeof createVisitorFixture>>['app'], question: string) =>
  app.request(`/api/v1/visitor/widgets/${WIDGET_SITE_CODE}/inquiries`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-parent-origin': ALLOWED_PARENT },
    body: JSON.stringify({ question }),
  });

const contact = (
  app: Awaited<ReturnType<typeof createVisitorFixture>>['app'],
  inquiryId: string,
  visitorToken: string,
) =>
  app.request(`/api/v1/visitor/inquiries/${inquiryId}/handoff`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-parent-origin': ALLOWED_PARENT },
    body: JSON.stringify({ visitorToken, contactName: null, contact: 'visitor@example.test' }),
  });

const start = async (app: Awaited<ReturnType<typeof createVisitorFixture>>['app'], question: string) => {
  const events = parseEvents(await (await ask(app, question)).text());
  return events[0]?.data as { inquiryId: string; visitorToken: string };
};

describe('visitor handoff mail', () => {
  it('queues one staff notice per recipient for an unanswered question and does not duplicate it', async () => {
    const { app, db } = await createVisitorFixture([...handoffEvents]);
    const { inquiryId, visitorToken } = await start(app, '未回答の質問です。');

    expect(db.prepare('SELECT kind, body FROM mail_outbox').all() as Array<{ kind: string; body: string }>).toEqual([
      expect.objectContaining({
        kind: 'staffHandoffNotice',
        body: expect.stringContaining(`https://reply.example.test/inquiries/${inquiryId}`),
      }),
    ]);
    expect((await contact(app, inquiryId, visitorToken)).status).toBe(204);
    const followUp = await app.request(`/api/v1/visitor/inquiries/${inquiryId}/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-parent-origin': ALLOWED_PARENT },
      body: JSON.stringify({ visitorToken, question: 'もう一つの未回答の質問です。' }),
    });
    expect(followUp.status).toBe(200);
    expect(db.prepare('SELECT kind FROM mail_outbox').all()).toHaveLength(1);
  });

  it('queues one notice when contact is submitted after an answered question', async () => {
    const { app, db } = await createVisitorFixture([...answeredEvents]);
    const { inquiryId, visitorToken } = await start(app, '回答できる質問です。');
    expect(db.prepare('SELECT COUNT(*) AS count FROM mail_outbox').get()).toEqual({ count: 0 });

    expect((await contact(app, inquiryId, visitorToken)).status).toBe(204);
    expect((await contact(app, inquiryId, visitorToken)).status).toBe(204);
    expect(db.prepare('SELECT kind, body FROM mail_outbox').all() as Array<{ kind: string; body: string }>).toEqual([
      expect.objectContaining({ kind: 'staffHandoffNotice', body: expect.stringContaining(inquiryId) }),
    ]);
  });

  it('does not queue mail for an answered question without a handoff', async () => {
    const { app, db } = await createVisitorFixture([...answeredEvents]);
    await start(app, '回答できる質問です。');
    expect(db.prepare('SELECT COUNT(*) AS count FROM mail_outbox').get()).toEqual({ count: 0 });
  });

  it('keeps the answer and contact response when mail queuing fails, and logs the failure', async () => {
    const { app, db } = await createVisitorFixture([...handoffEvents]);
    db.exec(
      "CREATE TRIGGER fail_mail_outbox BEFORE INSERT ON mail_outbox BEGIN SELECT RAISE(FAIL, 'mail unavailable'); END;",
    );
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const answer = await ask(app, '未回答の質問です。');
      const events = parseEvents(await answer.text());
      expect(answer.status).toBe(200);
      expect(events.map((event) => event.event)).toEqual(['inquiry', 'answer-delta', 'answer-finished']);
      const firstEvent = events[0];
      if (firstEvent === undefined) throw new Error('Expected inquiry event');
      const { inquiryId, visitorToken } = firstEvent.data as { inquiryId: string; visitorToken: string };
      expect((await contact(app, inquiryId, visitorToken)).status).toBe(204);
      expect(error).toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
  });
});
