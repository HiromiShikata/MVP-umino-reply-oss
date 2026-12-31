import { describe, expect, it } from 'vitest';
import { webCryptoPasswordHasher } from '../../crypto/WebCryptoPasswordHasher';
import { webCryptoRuntime } from '../../crypto/WebCryptoRuntime';
import { nodeSqliteClient } from '../../repository/sqlite/NodeSqliteClient';
import { createD1InquiryCallStore } from '../phone/D1InquiryCallStore';
import { createApp } from './createApp';
import { createFixtureDatabase, ORG_PRODUCTION, TENANT_SAMPLE_KOBO } from './testing/AppFixture';
import { createInMemoryRecordingFileStore } from './testing/InMemoryRecordingFileStore';
import { ALLOWED_PARENT, parseEvents, recordingEngine, WIDGET_SITE_CODE } from './testing/VisitorFixture';

describe('join-limit monthly AI cost composition', () => {
  it('hands a web question to staff without invoking the answer engine when phone spend reaches the limit', async () => {
    const { db } = await createFixtureDatabase();
    db.exec(`
      INSERT INTO web_widgets (id, tenant_id, site_code, allowed_origins_json, accepting_state) VALUES ('limit-widget', '${TENANT_SAMPLE_KOBO}', '${WIDGET_SITE_CODE}', '["${ALLOWED_PARENT}"]', 'accepting');
      INSERT INTO bot_profiles (tenant_id, bot_name, company_name, icon_storage_key, first_greeting) VALUES ('${TENANT_SAMPLE_KOBO}', 'Support Bot', 'Example', NULL, 'Welcome');
      INSERT INTO knowledge_documents (id, tenant_id, organization_id, title, body, source_url, status, updated_at) VALUES ('limit-document', '${TENANT_SAMPLE_KOBO}', NULL, 'Published', 'Answer', NULL, 'published', '2026-12-01T00:00:00.000Z');
      INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination) VALUES ('limit-line', '${TENANT_SAMPLE_KOBO}', NULL, '{}', '', NULL);
      INSERT INTO inquiries (id, tenant_id, organization_id, channel, phone_line_id, status, created_at) VALUES ('limit-phone-inquiry', '${TENANT_SAMPLE_KOBO}', '${ORG_PRODUCTION}', 'phone', 'limit-line', 'closed', '2026-12-01T00:00:00.000Z');
      UPDATE tenants SET ai_monthly_limit_yen = 3 WHERE id = '${TENANT_SAMPLE_KOBO}';
      INSERT INTO ai_usage_records (id, tenant_id, inquiry_id, occurred_at, cost_micro_yen) VALUES ('limit-phone-cost', '${TENANT_SAMPLE_KOBO}', 'limit-phone-inquiry', '2026-12-15T00:00:00.000Z', 3000000);
    `);
    const { engine, requests } = recordingEngine([
      { kind: 'verdict', verdict: { answered: true, handoff: false, knowledgeDocumentIds: ['limit-document'] } },
    ]);
    const app = createApp({
      sql: nodeSqliteClient(db),
      runtime: webCryptoRuntime(() => new Date('2026-12-30T00:00:00.000Z')),
      passwordHasher: webCryptoPasswordHasher(1),
      secureCookies: false,
      publicBaseUrl: 'https://reply.example.test',
      inquiryServiceState: 'released',
      answerEngine: engine,
      recordings: createInMemoryRecordingFileStore(),
    });

    const response = await app.request(`/api/v1/visitor/widgets/${WIDGET_SITE_CODE}/inquiries`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-parent-origin': ALLOWED_PARENT },
      body: JSON.stringify({ question: 'blocked' }),
    });
    const lastEvent = parseEvents(await response.text()).at(-1);
    expect(lastEvent?.data).toMatchObject({ handedOff: true });
    expect(requests).toHaveLength(0);
  });

  it('counts web spend for the phone limit in the current Japan month but ignores the previous month', async () => {
    const { db } = await createFixtureDatabase();
    db.exec(`
      INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination) VALUES ('limit-phone-line', '${TENANT_SAMPLE_KOBO}', NULL, '{}', '', NULL);
      INSERT INTO inquiries (id, tenant_id, organization_id, channel, phone_line_id, status, created_at) VALUES ('limit-store-inquiry', '${TENANT_SAMPLE_KOBO}', '${ORG_PRODUCTION}', 'phone', 'limit-phone-line', 'closed', '2026-12-01T00:00:00.000Z');
      UPDATE tenants SET ai_monthly_limit_yen = 3 WHERE id = '${TENANT_SAMPLE_KOBO}';
      INSERT INTO answer_usage_records (id, tenant_id, inquiry_id, occurred_at, input_tokens, output_tokens, cost_micro_yen) VALUES
        ('limit-web-current', '${TENANT_SAMPLE_KOBO}', 'limit-store-inquiry', '2026-12-01T00:00:00.000Z', 1, 1, 3000000),
        ('limit-web-previous', '${TENANT_SAMPLE_KOBO}', 'limit-store-inquiry', '2026-11-29T00:00:00.000Z', 1, 1, 3000000);
    `);
    const store = createD1InquiryCallStore({
      sql: nodeSqliteClient(db),
      recordings: createInMemoryRecordingFileStore(),
      tenantId: TENANT_SAMPLE_KOBO,
      inquiryId: 'limit-store-inquiry',
      clock: () => '2026-12-30T00:00:00.000Z',
      newId: () => 'limit-id',
      handoffNotifier: { notify: async () => undefined },
    });
    expect(await store.isAiSpendLimitReached()).toBe(true);
  });
});
