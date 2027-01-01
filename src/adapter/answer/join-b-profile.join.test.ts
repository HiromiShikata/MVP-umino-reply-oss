import { describe, expect, it } from 'vitest';
import { webCryptoPasswordHasher } from '../crypto/WebCryptoPasswordHasher';
import { webCryptoRuntime } from '../crypto/WebCryptoRuntime';
import { createApp } from '../endpoint/rest/createApp';
import { createFixtureDatabase, TENANT_OTHER, TENANT_SAMPLE_KOBO } from '../endpoint/rest/testing/AppFixture';
import { createInMemoryRecordingFileStore } from '../endpoint/rest/testing/InMemoryRecordingFileStore';
import { ALLOWED_PARENT, parseEvents, WIDGET_SITE_CODE } from '../endpoint/rest/testing/VisitorFixture';
import { nodeSqliteClient } from '../repository/sqlite/NodeSqliteClient';
import { openAIResponsesAnswerEngine } from './OpenAIResponsesAnswerEngine';

const sse = (events: unknown[]): ReadableStream<Uint8Array> => {
  const text = events
    .map((event) => `event: ${(event as { type: string }).type}\ndata: ${JSON.stringify(event)}\n\n`)
    .join('');
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text));
      controller.close();
    },
  });
};

describe('join-b answer profile', () => {
  it('uses the tenant bot profile company name in the Responses instructions', async () => {
    const { db } = await createFixtureDatabase();
    db.exec(`
      INSERT INTO web_widgets (id, tenant_id, site_code, allowed_origins_json, accepting_state) VALUES
        ('widget-sample-kobo', '${TENANT_SAMPLE_KOBO}', '${WIDGET_SITE_CODE}', '["${ALLOWED_PARENT}"]', 'accepting'),
        ('widget-other', '${TENANT_OTHER}', 'other-web', '["https://other.example"]', 'accepting');
      INSERT INTO bot_profiles (tenant_id, bot_name, company_name, icon_storage_key, first_greeting) VALUES
        ('${TENANT_SAMPLE_KOBO}', 'Sample Bot', 'サンプル商事', NULL, 'ご質問をどうぞ。'),
        ('${TENANT_OTHER}', 'Other Bot', '別テナント', NULL, 'Hello');
      INSERT INTO knowledge_documents (id, tenant_id, organization_id, title, body, source_url, status, updated_at) VALUES
        ('K03', '${TENANT_SAMPLE_KOBO}', NULL, '代表者', '代表者情報です。', NULL, 'published', '2026-12-28T00:00:00.000Z');
    `);
    const calls: Array<{ body: Record<string, unknown> }> = [];
    const fakeFetch: typeof fetch = async (_input, init) => {
      calls.push({ body: JSON.parse(String(init?.body)) as Record<string, unknown> });
      return new Response(
        sse([
          {
            type: 'response.output_text.delta',
            delta: '{"answered":true,"handoff":false,"knowledge_ids":["K03"],"answer":"代表者です。"}',
          },
          { type: 'response.completed', response: { usage: { input_tokens: 300, output_tokens: 20 } } },
        ]),
        { status: 200, headers: { 'content-type': 'text/event-stream' } },
      );
    };
    const app = createApp({
      sql: nodeSqliteClient(db),
      runtime: webCryptoRuntime(),
      passwordHasher: webCryptoPasswordHasher(1),
      secureCookies: false,
      publicBaseUrl: 'https://reply.example.test',
      inquiryServiceState: 'released',
      answerEngine: openAIResponsesAnswerEngine({
        baseUrl: 'https://example.test/v1',
        apiKey: 'test-key',
        model: 'gpt-test',
        fetch: fakeFetch,
      }),
      visitorRequestsPerMinute: 10,
      recordings: createInMemoryRecordingFileStore(),
    });

    const answer = await app.request(`/api/v1/visitor/widgets/${WIDGET_SITE_CODE}/inquiries`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-parent-origin': ALLOWED_PARENT },
      body: JSON.stringify({ question: '代表者について教えてください。' }),
    });
    expect(answer.status).toBe(200);
    expect(parseEvents(await answer.text()).at(-1)?.event).toBe('answer-finished');
    const instructions = String(calls[0]?.body.instructions);
    expect(instructions).toContain('サンプル商事');
    expect(instructions).not.toContain('星砂ラボ');
  });
});
