import { describe, expect, it } from 'vitest';
import { webCryptoPasswordHasher } from '../../crypto/WebCryptoPasswordHasher';
import { webCryptoRuntime } from '../../crypto/WebCryptoRuntime';
import { d1OutboxMailPort } from '../../mail/D1OutboxMailPort';
import { d1InquiryCallRepository } from '../../repository/d1/D1InquiryCallRepository';
import { nodeSqliteClient } from '../../repository/sqlite/NodeSqliteClient';
import { createD1InquiryCallStore } from '../phone/D1InquiryCallStore';
import { phoneHandoffNotifier } from '../phone/phoneHandoffNotifier';
import { createApp } from './createApp';
import { createFixtureDatabase, ORG_PRODUCTION, TENANT_SAMPLE_KOBO } from './testing/AppFixture';
import { createInMemoryRecordingFileStore } from './testing/InMemoryRecordingFileStore';
import { ALLOWED_PARENT, recordingEngine, WIDGET_SITE_CODE } from './testing/VisitorFixture';

describe('join-c handoff composition', () => {
  it('queues one notice for each eligible recipient from web and phone handoffs with a PUBLIC_BASE_URL link', async () => {
    const { db } = await createFixtureDatabase();
    db.exec(`
      INSERT INTO web_widgets (id, tenant_id, site_code, allowed_origins_json, accepting_state)
      VALUES ('widget-join-c', '${TENANT_SAMPLE_KOBO}', '${WIDGET_SITE_CODE}', '["${ALLOWED_PARENT}"]', 'accepting');
      INSERT INTO bot_profiles (tenant_id, bot_name, company_name, icon_storage_key, first_greeting)
      VALUES ('${TENANT_SAMPLE_KOBO}', 'Support Bot', 'Example Company', NULL, 'Welcome');
      INSERT INTO knowledge_documents (id, tenant_id, organization_id, title, body, source_url, status, updated_at)
      VALUES ('join-c-k', '${TENANT_SAMPLE_KOBO}', NULL, 'Published', 'Answer', NULL, 'published', '2026-12-28T00:00:00.000Z');
      INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination)
      VALUES ('join-c-line', '${TENANT_SAMPLE_KOBO}', NULL, '{"start":"09:00","end":"22:00"}', '', NULL);
    `);
    const sql = nodeSqliteClient(db);
    const recordings = createInMemoryRecordingFileStore();
    const runtime = webCryptoRuntime(() => new Date('2026-12-28T00:00:00.000Z'));
    const notifier = phoneHandoffNotifier({
      sql,
      runtime,
      publicBaseUrl: 'https://reply.example',
    });
    const app = createApp({
      sql,
      runtime,
      passwordHasher: webCryptoPasswordHasher(1),
      secureCookies: false,
      publicBaseUrl: 'https://reply.example.test',
      inquiryServiceState: 'released',
      answerEngine: recordingEngine([
        { kind: 'verdict', verdict: { answered: false, handoff: true, knowledgeDocumentIds: [] } },
        { kind: 'completed', usage: { inputTokens: 1, outputTokens: 1 } },
      ]).engine,
      inquiryHandoffNotifier: notifier,
      mail: d1OutboxMailPort({ sql, runtime }),
      recordings,
    });
    const webResponse = await app.request(`/api/v1/visitor/widgets/${WIDGET_SITE_CODE}/inquiries`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-parent-origin': ALLOWED_PARENT },
      body: JSON.stringify({ question: 'unknown' }),
    });
    const webEvents = (await webResponse.text()).split('\n\n').join('\n');
    const inquiryId = /"inquiryId":"([^"]+)"/.exec(webEvents)?.[1];
    const visitorToken = /"visitorToken":"([^"]+)"/.exec(webEvents)?.[1];
    expect(inquiryId).toBeDefined();
    expect(visitorToken).toBeDefined();
    await app.request(`/api/v1/visitor/inquiries/${inquiryId}/handoff`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-parent-origin': ALLOWED_PARENT },
      body: JSON.stringify({
        visitorToken,
        contactName: 'Visitor',
        contactEmail: 'visitor@example.test',
        contactPhone: null,
      }),
    });

    await d1InquiryCallRepository(sql).createInboundCall({
      inquiryId: 'join-c-phone',
      tenantId: TENANT_SAMPLE_KOBO,
      organizationId: ORG_PRODUCTION,
      phoneLineId: 'join-c-line',
      startedAt: '2026-12-28T01:00:00.000Z',
    });
    const phoneStore = createD1InquiryCallStore({
      sql,
      recordings,
      tenantId: TENANT_SAMPLE_KOBO,
      inquiryId: 'join-c-phone',
      clock: () => '2026-12-28T01:01:00.000Z',
      newId: (() => {
        let n = 0;
        return () => `join-c-id-${++n}`;
      })(),
      handoffNotifier: notifier,
    });
    await phoneStore.recordHandoff('ungrounded_answer');

    const rows = db.prepare('SELECT to_address, body FROM mail_outbox ORDER BY created_at, id').all() as Array<{
      to_address: string;
      body: string;
    }>;
    expect(rows).toHaveLength(3);
    expect(new Set(rows.map(({ to_address }) => to_address))).toHaveLength(2);
    expect(rows.every(({ body }) => body.includes('https://reply.example/'))).toBe(true);
    expect(
      [...new Set(rows.map(({ to_address }) => to_address))]
        .map((address) => rows.filter((row) => row.to_address === address).length)
        .sort(),
    ).toEqual([1, 2]);
  });
});
