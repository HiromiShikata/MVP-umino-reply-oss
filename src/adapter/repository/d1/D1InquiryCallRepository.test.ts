import { describe, expect, it } from 'vitest';
import { createFixtureDatabase, ORG_PRODUCTION, TENANT_SAMPLE_KOBO } from '../../endpoint/rest/testing/AppFixture';
import { nodeSqliteClient } from '../sqlite/NodeSqliteClient';
import { d1InquiryCallRepository } from './D1InquiryCallRepository';
import { d1PhoneLineRepository } from './D1PhoneLineRepository';
import { d1PublishedKnowledgeRepository } from './D1PublishedKnowledgeRepository';

const createRepositories = async () => {
  const { db } = await createFixtureDatabase();
  db.exec(`
    INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination)
      VALUES ('line-1', '${TENANT_SAMPLE_KOBO}', '+15550100001', '{"open":"09:00","close":"22:00"}', 'ただいま受付時間外です。', NULL);
    INSERT INTO knowledge_documents (id, tenant_id, organization_id, title, body, source_url, status, updated_at) VALUES
      ('kd-published', '${TENANT_SAMPLE_KOBO}', NULL, '営業電話', 'かかってきません。', NULL, 'published', '2026-12-28T00:00:00.000Z'),
      ('kd-draft', '${TENANT_SAMPLE_KOBO}', NULL, '下書き', '未公開', NULL, 'draft', '2026-12-28T00:00:00.000Z');
  `);
  const sql = nodeSqliteClient(db);
  return { db, sql, calls: d1InquiryCallRepository(sql) };
};

const startCall = async (calls: ReturnType<typeof d1InquiryCallRepository>, inquiryId = 'inq-1') =>
  calls.createInboundCall({
    inquiryId,
    tenantId: TENANT_SAMPLE_KOBO,
    organizationId: ORG_PRODUCTION,
    phoneLineId: 'line-1',
    startedAt: '2026-12-29T03:00:00.000Z',
  });

describe('D1InquiryCallRepository', () => {
  it('creates a phone inquiry with its call, and lists it with the organization for the tenant only', async () => {
    const { db, calls } = await createRepositories();
    await startCall(calls);
    db.exec(`INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination)
        VALUES ('line-other', 'tenant-other', '+15550100002', '{"open":"09:00","close":"22:00"}', 'x', NULL);
      INSERT INTO inquiries (id, tenant_id, organization_id, channel, status, created_at, phone_line_id)
        VALUES ('inq-other', 'tenant-other', NULL, 'phone', 'open', '2026-12-29T03:00:00.000Z', 'line-other');`);
    const listed = await calls.listCalls(TENANT_SAMPLE_KOBO);
    expect(listed.map((row) => [row.inquiryId, row.organizationId, row.handoffReason])).toEqual([
      ['inq-1', ORG_PRODUCTION, null],
    ]);
    expect(await calls.readCall('tenant-other', 'inq-1')).toBeNull();
  });

  it('reads the captured reception of a call in the list and the single read, and null for a call without one', async () => {
    const { db, calls } = await createRepositories();
    await startCall(calls, 'inq-1');
    await startCall(calls, 'inq-2');
    db.exec(`INSERT INTO inquiry_call_receptions (inquiry_call_id, tenant_id, purpose, company_name, person_name, callback_phone_number, captured_at)
        VALUES ('inq-1', '${TENANT_SAMPLE_KOBO}', 'Sample purpose', 'Sample Company', NULL, '+15550100009', '2026-12-29T03:01:00.000Z');`);
    const listed = await calls.listCalls(TENANT_SAMPLE_KOBO);
    const receptionOf = (inquiryId: string) => listed.find((row) => row.inquiryId === inquiryId)?.reception;
    expect(receptionOf('inq-1')).toEqual({
      purpose: 'Sample purpose',
      companyName: 'Sample Company',
      personName: null,
      callbackPhoneNumber: '+15550100009',
    });
    expect(receptionOf('inq-2')).toBeNull();
    expect((await calls.readCall(TENANT_SAMPLE_KOBO, 'inq-1'))?.reception?.companyName).toBe('Sample Company');
  });

  it('writes transcript only when the repository is asked to, and withdrawal removes it and keeps the consent history', async () => {
    const { db, calls } = await createRepositories();
    await startCall(calls);
    await calls.recordConsent({
      id: 'c1',
      callId: 'inq-1',
      consentType: 'recording',
      granted: false,
      occurredAt: 't1',
    });
    await calls.recordConsent({
      id: 'c2',
      callId: 'inq-1',
      consentType: 'transcript',
      granted: true,
      occurredAt: 't2',
    });
    await calls.appendTranscriptSegment({
      id: 's1',
      callId: 'inq-1',
      startOffsetMs: 1200,
      speaker: 'visitor',
      text: '営業電話はかかってきますか',
      occurredAt: 't3',
    });
    const before = await calls.readCall(TENANT_SAMPLE_KOBO, 'inq-1');
    expect(before?.transcriptConsent).toBe(true);
    expect(await calls.listTranscript('inq-1')).toEqual([
      { startOffsetMs: 1200, speaker: 'visitor', text: '営業電話はかかってきますか' },
    ]);

    await calls.withdrawCallContent({ callId: 'inq-1', withdrawnAt: 't4', ids: ['w1', 'w2'] });
    const after = await calls.readCall(TENANT_SAMPLE_KOBO, 'inq-1');
    expect(after).toMatchObject({ transcriptConsent: false, recordingConsent: false, recordingStorageKey: null });
    expect(await calls.listTranscript('inq-1')).toEqual([]);
    const consents = db.prepare('SELECT consent_type, granted FROM inquiry_call_consents ORDER BY id').all();
    expect(consents).toEqual([
      { consent_type: 'recording', granted: 0 },
      { consent_type: 'transcript', granted: 1 },
      { consent_type: 'recording', granted: 0 },
      { consent_type: 'transcript', granted: 0 },
    ]);
  });

  it('records one handoff per call and moves the inquiry to handoff', async () => {
    const { db, calls } = await createRepositories();
    await startCall(calls);
    await calls.recordHandoff({ id: 'h1', callId: 'inq-1', reason: 'ungrounded_answer' });
    await calls.recordHandoff({ id: 'h2', callId: 'inq-1', reason: 'monthly_ai_usage_limit' });
    await calls.setHandoffContactPhone({ callId: 'inq-1', phone: '09012345678' });
    const rows = db.prepare('SELECT id, reason, contact_phone, status FROM inquiry_handoffs').all();
    expect(rows).toEqual([{ id: 'h1', reason: 'ungrounded_answer', contact_phone: '09012345678', status: 'waiting' }]);
    expect(db.prepare("SELECT status FROM inquiries WHERE id = 'inq-1'").get()).toEqual({ status: 'handoff' });
  });

  it("finds the phone line by its number and the inquiry's line, and reads only published knowledge", async () => {
    const { sql, calls } = await createRepositories();
    await startCall(calls);
    const line = await d1PhoneLineRepository(sql).findByPhoneNumber('+15550100001');
    expect(line).toMatchObject({ id: 'line-1', tenantId: TENANT_SAMPLE_KOBO, organizationId: null });
    expect(await d1PhoneLineRepository(sql).findByInquiryId('inq-1')).toEqual({
      id: 'line-1',
      tenantId: TENANT_SAMPLE_KOBO,
      organizationId: null,
      receptionHours: { open: '09:00', close: '22:00' },
      outOfHoursGuidance: 'ただいま受付時間外です。',
      receptionMode: 'answer_registered',
      recordingMode: 'ask_consent',
    });
    expect(await d1PhoneLineRepository(sql).findByPhoneNumber('+15550109999')).toBeNull();
    expect((await d1PublishedKnowledgeRepository(sql).listPublished(TENANT_SAMPLE_KOBO)).map((doc) => doc.id)).toEqual([
      'kd-published',
    ]);
  });
});
