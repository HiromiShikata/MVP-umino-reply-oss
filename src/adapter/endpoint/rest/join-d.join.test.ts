import { describe, expect, it } from 'vitest';
import { webCryptoPasswordHasher } from '../../crypto/WebCryptoPasswordHasher';
import { webCryptoRuntime } from '../../crypto/WebCryptoRuntime';
import { nodeSqliteClient } from '../../repository/sqlite/NodeSqliteClient';
import { createD1InquiryCallStore } from '../phone/D1InquiryCallStore';
import { InquiryCallSession, type RealtimeConnection } from '../phone/InquiryCallSession';
import { createTwilioMediaStreamSimulator } from '../phone/TwilioMediaStreamSimulator.test-support';
import { createApp } from './createApp';
import { createFixtureDatabase, SIGN_IN_EMAIL, signIn, TENANT_SAMPLE_KOBO } from './testing/AppFixture';
import { createInMemoryRecordingFileStore } from './testing/InMemoryRecordingFileStore';
import { ALLOWED_PARENT, parseEvents, recordingEngine, WIDGET_SITE_CODE } from './testing/VisitorFixture';

class RealtimeFake implements RealtimeConnection {
  readonly sent: string[] = [];
  private readonly listeners: Array<(event: string) => void> = [];
  send(event: string): void {
    this.sent.push(event);
  }
  onEvent(listener: (event: string) => void): void {
    this.listeners.push(listener);
  }
  close(): void {}
  emit(event: Record<string, unknown>): void {
    for (const listener of this.listeners) listener(JSON.stringify(event));
  }
}

describe('join-d monthly AI cost composition', () => {
  it('sums web and phone cost in settings and tenant detail and blocks both channels at the Japan-month limit', async () => {
    const { db } = await createFixtureDatabase();
    db.exec(`
      INSERT INTO web_widgets (id, tenant_id, site_code, allowed_origins_json, accepting_state)
      VALUES ('widget-join-d', '${TENANT_SAMPLE_KOBO}', '${WIDGET_SITE_CODE}', '["${ALLOWED_PARENT}"]', 'accepting');
      INSERT INTO bot_profiles (tenant_id, bot_name, company_name, icon_storage_key, first_greeting)
      VALUES ('${TENANT_SAMPLE_KOBO}', 'Support Bot', 'Example Company', NULL, 'Welcome');
      INSERT INTO knowledge_documents (id, tenant_id, organization_id, title, body, source_url, status, updated_at)
      VALUES ('join-d-k', '${TENANT_SAMPLE_KOBO}', NULL, 'Published', 'Answer', NULL, 'published', '2027-01-01T00:00:00.000Z');
      INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination)
      VALUES ('join-d-line', '${TENANT_SAMPLE_KOBO}', NULL, '{"start":"09:00","end":"22:00"}', '', NULL);
      INSERT INTO inquiries (id, tenant_id, organization_id, channel, web_widget_id, phone_line_id, status, created_at)
      VALUES ('join-d-web-inquiry', '${TENANT_SAMPLE_KOBO}', NULL, 'web', 'widget-join-d', NULL, 'closed', '2027-01-01T00:00:00.000Z'),
        ('join-d-phone-inquiry', '${TENANT_SAMPLE_KOBO}', NULL, 'phone', NULL, 'join-d-line', 'closed', '2027-01-01T00:00:00.000Z');
      INSERT INTO inquiry_calls (id, inquiry_id, started_at, recording_consent, transcript_consent)
      VALUES ('join-d-phone-inquiry', 'join-d-phone-inquiry', '2027-01-01T00:00:00.000Z', 0, 0);
      UPDATE tenants SET ai_monthly_limit_yen = 3 WHERE id = '${TENANT_SAMPLE_KOBO}';
      INSERT INTO answer_usage_records (id, tenant_id, inquiry_id, occurred_at, input_tokens, output_tokens, cost_micro_yen)
      VALUES ('join-d-web', '${TENANT_SAMPLE_KOBO}', 'join-d-web-inquiry', '2027-01-01T00:10:00.000Z', 1, 1, 3000000);
      INSERT INTO ai_usage_records (id, tenant_id, inquiry_id, occurred_at, cost_micro_yen)
      VALUES ('join-d-phone', '${TENANT_SAMPLE_KOBO}', 'join-d-phone-inquiry', '2027-01-01T00:20:00.000Z', 1);
    `);
    const runtime = webCryptoRuntime(() => new Date('2026-12-31T15:30:00.000Z'));
    const { engine, requests } = recordingEngine([
      { kind: 'verdict', verdict: { answered: true, handoff: false, knowledgeDocumentIds: ['join-d-k'] } },
      { kind: 'answer-delta', text: 'answer' },
      { kind: 'completed', usage: { inputTokens: 1, outputTokens: 1 } },
    ]);
    const app = createApp({
      sql: nodeSqliteClient(db),
      runtime,
      passwordHasher: webCryptoPasswordHasher(1),
      secureCookies: false,
      publicBaseUrl: 'https://reply.example.test',
      inquiryServiceState: 'released',
      answerEngine: engine,
      recordings: createInMemoryRecordingFileStore(),
    });
    const owner = await signIn(app, SIGN_IN_EMAIL.owner);
    const settings = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/settings/tenant`, {
      headers: { cookie: owner },
    });
    const detail = await app.request(`/api/v1/admin/tenants/${TENANT_SAMPLE_KOBO}`, {
      headers: { cookie: await signIn(app, SIGN_IN_EMAIL.superAdmin) },
    });
    expect.soft(await settings.json()).toMatchObject({ aiMonthlyUsageYen: 4, aiMonthlyLimitYen: 3 });
    expect.soft(await detail.json()).toMatchObject({ aiUsage: { monthYen: 4, capYen: 3 } });

    const web = await app.request(`/api/v1/visitor/widgets/${WIDGET_SITE_CODE}/inquiries`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-parent-origin': ALLOWED_PARENT },
      body: JSON.stringify({ question: 'blocked' }),
    });
    const webFinished = parseEvents(await web.text()).at(-1)?.data as { handedOff: boolean };
    expect(webFinished.handedOff).toBe(true);
    expect(requests).toHaveLength(0);

    const realtime = new RealtimeFake();
    const handoffs: string[] = [];
    const store = createD1InquiryCallStore({
      sql: nodeSqliteClient(db),
      recordings: createInMemoryRecordingFileStore(),
      tenantId: TENANT_SAMPLE_KOBO,
      inquiryId: 'join-d-phone-inquiry',
      clock: () => '2026-12-31T15:30:00.000Z',
      newId: () => crypto.randomUUID(),
      handoffNotifier: {
        notify: async ({ inquiryId }) => {
          handoffs.push(inquiryId);
        },
      },
    });
    const session = new InquiryCallSession({
      realtime,
      store,
      reportAnswerFailure: async () => undefined,
      clock: () => '2026-12-31T15:30:00.000Z',
      isReceptionOpen: () => true,
      outOfHoursGuidance: '',
      companyName: 'テスト株式会社',
      publishedKnowledgeIds: ['join-d-k'],
    });
    const twilio = createTwilioMediaStreamSimulator();
    await session.handleSocketMessage(twilio.start());
    realtime.emit({ type: 'conversation.item.input_audio_transcription.completed', transcript: 'はい' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    realtime.emit({ type: 'conversation.item.input_audio_transcription.completed', transcript: 'はい' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    realtime.emit({ type: 'conversation.item.input_audio_transcription.completed', transcript: 'blocked' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(handoffs).toEqual(['join-d-phone-inquiry']);
  });
});
