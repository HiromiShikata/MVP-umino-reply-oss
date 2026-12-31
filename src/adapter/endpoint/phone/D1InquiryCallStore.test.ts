import { describe, expect, it } from 'vitest';
import type { InquiryHandoffNotifier } from '../../../domain/usecase/adapter-interface/InquiryHandoffNotifier';
import type { RecordingFileStore } from '../../../domain/usecase/adapter-interface/RecordingFileStore';
import { inquiryList } from '../../../domain/usecase/inquiry/InquiryList';
import { d1InquiryCallRepository } from '../../repository/d1/D1InquiryCallRepository';
import { d1InquiryRepository } from '../../repository/d1/D1InquiryRepository';
import { d1OrganizationRepository } from '../../repository/d1/D1OrganizationRepository';
import { d1UserViewableOrganizationRepository } from '../../repository/d1/D1UserViewableOrganizationRepository';
import { nodeSqliteClient } from '../../repository/sqlite/NodeSqliteClient';
import { createFixtureDatabase, ORG_PRODUCTION, TENANT_SAMPLE_KOBO } from '../rest/testing/AppFixture';
import { createD1InquiryCallStore } from './D1InquiryCallStore';

const createStore = async (clock: () => string = () => '2026-12-29T03:01:00.000Z') => {
  const { db } = await createFixtureDatabase();
  db.exec(`
    INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination)
      VALUES ('line-1', '${TENANT_SAMPLE_KOBO}', '+15550100001', '{"open":"09:00","close":"22:00"}', 'ただいま受付時間外です。', NULL);
  `);
  const sql = nodeSqliteClient(db);
  await d1InquiryCallRepository(sql).createInboundCall({
    inquiryId: 'inq-1',
    tenantId: TENANT_SAMPLE_KOBO,
    organizationId: ORG_PRODUCTION,
    phoneLineId: 'line-1',
    startedAt: '2026-12-29T03:00:00.000Z',
  });
  const notified: Array<{ tenantId: string; inquiryId: string; handoffRowsWhenNotified: number }> = [];
  const handoffNotifier: InquiryHandoffNotifier = {
    async notify(handoff) {
      const rows = await sql.all<{ id: string }>('SELECT id FROM inquiry_handoffs WHERE inquiry_id = ?', [
        handoff.inquiryId,
      ]);
      notified.push({ ...handoff, handoffRowsWhenNotified: rows.length });
    },
  };
  let counter = 0;
  const store = createD1InquiryCallStore({
    sql,
    recordings: {
      put: async () => undefined,
      get: async () => null,
      delete: async () => undefined,
    } as RecordingFileStore,
    tenantId: TENANT_SAMPLE_KOBO,
    inquiryId: 'inq-1',
    clock,
    newId: () => `id-${++counter}`,
    handoffNotifier,
  });
  return { db, sql, store, notified };
};

describe('D1InquiryCallStore', () => {
  it('shows an automatically answered call as 回答済み in both inquiry and call lists after the call ends', async () => {
    const { sql, store } = await createStore();
    await store.endCall('2026-12-29T03:01:00.000Z');

    const inquiryRepository = d1InquiryRepository(sql);
    const inquiryResult = await inquiryList({
      inquiryRepository,
      organizationRepository: d1OrganizationRepository(sql),
      userViewableOrganizationRepository: d1UserViewableOrganizationRepository(sql),
    })({
      actor: {
        userId: 'user-owner',
        tenantId: TENANT_SAMPLE_KOBO,
        roleKind: 'owner',
        permissions: ['InquiryHandling'],
      },
      tenantId: TENANT_SAMPLE_KOBO,
      channel: 'phone',
      assignee: null,
      query: null,
      status: null,
    });
    const callRows = await d1InquiryCallRepository(sql).listCalls(TENANT_SAMPLE_KOBO);

    expect(inquiryResult.inquiries).toEqual([expect.objectContaining({ id: 'inq-1', status: 'answered' })]);
    expect(callRows).toEqual([
      expect.objectContaining({ inquiryId: 'inq-1', handoffReason: null, endedAt: '2026-12-29T03:01:00.000Z' }),
    ]);
  });

  it('notifies the handoff with its tenant and inquiry after the handoff row is stored', async () => {
    const { store, notified } = await createStore();
    await store.recordHandoff('ungrounded_answer');
    expect(notified).toEqual([{ tenantId: TENANT_SAMPLE_KOBO, inquiryId: 'inq-1', handoffRowsWhenNotified: 1 }]);
  });

  it('sends the inquiry handoff notification only once when the same inquiry records a handoff again', async () => {
    const { store, notified } = await createStore();
    await store.recordHandoff('outside_reception_hours');
    expect(notified).toHaveLength(1);
    expect(notified[0]).toMatchObject({ tenantId: TENANT_SAMPLE_KOBO, inquiryId: 'inq-1' });
    await store.recordHandoff('outside_reception_hours');
    expect(notified).toHaveLength(1);
    expect(notified.map((n) => [n.tenantId, n.inquiryId])).toEqual([[TENANT_SAMPLE_KOBO, 'inq-1']]);
  });
});

describe('D1InquiryCallStore AI spend', () => {
  it('records AI cost for the tenant and inquiry and sums only the current Japan month', async () => {
    const { db, sql, store } = await createStore();
    db.exec(`
      UPDATE tenants SET ai_monthly_limit_yen = 10000 WHERE id = '${TENANT_SAMPLE_KOBO}';
      INSERT INTO ai_usage_records (id, tenant_id, inquiry_id, occurred_at, cost_micro_yen) VALUES
        ('cost-current', '${TENANT_SAMPLE_KOBO}', 'inq-1', '2026-12-01T00:00:00.000Z', 9999999999),
        ('cost-next-month', '${TENANT_SAMPLE_KOBO}', 'inq-1', '2026-12-31T15:00:00.000Z', 999999999999),
        ('cost-other-tenant', 'tenant-other', NULL, '2026-12-29T00:00:00.000Z', 999999999999);
    `);
    await store.recordAiCost(1);
    expect(
      db.prepare("SELECT tenant_id, inquiry_id, cost_micro_yen FROM ai_usage_records WHERE id = 'id-1'").get(),
    ).toEqual({
      tenant_id: TENANT_SAMPLE_KOBO,
      inquiry_id: 'inq-1',
      cost_micro_yen: 1,
    });
    expect(await store.isAiSpendLimitReached()).toBe(true);
    expect(
      await sql.first<{ cost_micro_yen: number }>('SELECT cost_micro_yen FROM ai_usage_records WHERE id = ?', ['id-1']),
    ).toEqual({
      cost_micro_yen: 1,
    });
  });

  it('always reaches the spend limit when the tenant limit is zero', async () => {
    const { db, store } = await createStore();
    db.exec(`UPDATE tenants SET ai_monthly_limit_yen = 0 WHERE id = '${TENANT_SAMPLE_KOBO}';`);
    expect(await store.isAiSpendLimitReached()).toBe(true);
  });

  it('counts phone AI spend from the final UTC day toward the following Japan month', async () => {
    const { db, store } = await createStore(() => '2026-12-31T15:00:00.000Z');
    db.exec(`UPDATE tenants SET ai_monthly_limit_yen = 1 WHERE id = '${TENANT_SAMPLE_KOBO}';`);

    await store.recordAiCost(1_000_000);

    expect(await store.isAiSpendLimitReached()).toBe(true);
  });

  it('records received audio transcription cost once when the call ends', async () => {
    const { db, store } = await createStore();
    await store.recordConsent('recording', true);
    store.recordReceivedAudio(Buffer.alloc(8000).toString('base64'));
    await store.endCall('2026-12-29T03:01:00.000Z');
    const rows = db.prepare('SELECT tenant_id, inquiry_id, cost_micro_yen FROM ai_usage_records').all();
    expect(rows).toEqual([{ tenant_id: TENANT_SAMPLE_KOBO, inquiry_id: 'inq-1', cost_micro_yen: 11250 }]);
  });
});
