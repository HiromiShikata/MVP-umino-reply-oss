import type { SQLInputValue } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import {
  createFixtureDatabase,
  ORG_PRODUCTION,
  TENANT_OTHER,
  TENANT_SAMPLE_KOBO,
  USER_STAFF,
} from './adapter/endpoint/rest/testing/AppFixture';
import { createInMemoryRecordingFileStore } from './adapter/endpoint/rest/testing/InMemoryRecordingFileStore';
import worker from './worker';

const createD1Database = (database: import('node:sqlite').DatabaseSync): D1Database =>
  ({
    prepare(sql: string) {
      return {
        bind(...parameters: SQLInputValue[]) {
          return {
            async all<T>() {
              return { results: database.prepare(sql).all(...parameters) as T[] };
            },
            async first<T>() {
              return (database.prepare(sql).get(...parameters) as T | undefined) ?? null;
            },
            async run() {
              database.prepare(sql).run(...parameters);
              return { success: true, meta: {} };
            },
          };
        },
      };
    },
  }) as unknown as D1Database;

const createEnvironment = (
  database: import('node:sqlite').DatabaseSync,
  recordings: ReturnType<typeof createInMemoryRecordingFileStore>,
): import('./worker').Env =>
  ({
    DB: createD1Database(database),
    RECORDINGS: { delete: (key: string) => recordings.delete(key) },
    PUBLIC_BASE_URL: 'https://reply.example.test',
    INQUIRY_SERVICE_STATE: 'released',
  }) as import('./worker').Env;

const insertPhoneInquiry = (
  database: import('node:sqlite').DatabaseSync,
  input: { id: string; tenantId: string; lineId: string; createdAt: string; startedAt: string; key: string },
) => {
  database
    .prepare(
      "INSERT INTO inquiries (id, tenant_id, organization_id, channel, phone_line_id, status, created_at) VALUES (?, ?, ?, 'phone', ?, 'closed', ?)",
    )
    .run(input.id, input.tenantId, ORG_PRODUCTION, input.lineId, input.createdAt);
  database
    .prepare(
      'INSERT INTO inquiry_calls (id, inquiry_id, started_at, ended_at, recording_consent, transcript_consent, recording_storage_key) VALUES (?, ?, ?, ?, 1, 1, ?)',
    )
    .run(`${input.id}-call`, input.id, input.startedAt, input.startedAt, input.key);
};

describe('worker scheduled retention', () => {
  it('purges recordings and inquiry descendants by each tenant setting while preserving AI cost totals', async () => {
    const { db } = await createFixtureDatabase();
    const recordings = createInMemoryRecordingFileStore();
    const now = new Date();
    const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
    db.exec(`
      INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination)
      VALUES ('retention-line', '${TENANT_SAMPLE_KOBO}', NULL, '{}', '', NULL);
      UPDATE tenants SET recording_retention_days = 30, transcript_retention_days = 60 WHERE id = '${TENANT_SAMPLE_KOBO}';
      INSERT INTO inquiries (id, tenant_id, organization_id, channel, phone_line_id, status, created_at)
      VALUES ('retention-old', '${TENANT_SAMPLE_KOBO}', '${ORG_PRODUCTION}', 'phone', 'retention-line', 'closed', '${daysAgo(90)}');
      INSERT INTO inquiry_messages (id, inquiry_id, sender, body, created_at) VALUES ('retention-message', 'retention-old', 'visitor', 'old', '${daysAgo(90)}');
      INSERT INTO inquiry_handoffs (id, inquiry_id, reason, status) VALUES ('retention-handoff', 'retention-old', 'staff_requested', 'waiting');
      INSERT INTO inquiry_calls (id, inquiry_id, started_at, ended_at, recording_consent, transcript_consent, recording_storage_key)
      VALUES ('retention-call', 'retention-old', '${daysAgo(90)}', '${daysAgo(90)}', 1, 1, 'retention-old-key');
      INSERT INTO inquiry_call_consents (id, inquiry_call_id, consent_type, granted, occurred_at) VALUES
        ('retention-consent-recording', 'retention-call', 'recording', 1, '${daysAgo(90)}'),
        ('retention-consent-transcript', 'retention-call', 'transcript', 1, '${daysAgo(90)}');
      INSERT INTO inquiry_call_transcript_segments (id, inquiry_call_id, start_offset_ms, text) VALUES ('retention-segment', 'retention-call', 0, 'old');
      INSERT INTO inquiry_error_reports (id, inquiry_message_id, inquiry_id, reason, reported_by_user_id, created_at)
      VALUES ('retention-error', 'retention-message', 'retention-old', 'bad', '${USER_STAFF}', '${daysAgo(90)}');
      INSERT INTO answer_usage_records (id, tenant_id, inquiry_id, occurred_at, input_tokens, output_tokens, cost_micro_yen)
      VALUES ('retention-answer-cost', '${TENANT_SAMPLE_KOBO}', 'retention-old', '${daysAgo(90)}', 1, 1, 3000000);
      INSERT INTO ai_usage_records (id, tenant_id, inquiry_id, occurred_at, cost_micro_yen)
      VALUES ('retention-phone-cost', '${TENANT_SAMPLE_KOBO}', 'retention-old', '${daysAgo(90)}', 4000000);
      INSERT INTO inquiries (id, tenant_id, organization_id, channel, phone_line_id, status, created_at)
      VALUES ('retention-recent-inquiry', '${TENANT_SAMPLE_KOBO}', '${ORG_PRODUCTION}', 'phone', 'retention-line', 'closed', '${daysAgo(10)}');
      INSERT INTO inquiry_calls (id, inquiry_id, started_at, ended_at, recording_consent, transcript_consent, recording_storage_key)
      VALUES ('retention-recent-call', 'retention-recent-inquiry', '${daysAgo(40)}', '${daysAgo(40)}', 1, 1, 'retention-recent-key');
    `);
    await recordings.put('retention-old-key', new Uint8Array([1]));
    await recordings.put('retention-recent-key', new Uint8Array([2]));
    const before = db
      .prepare(
        'SELECT COALESCE(SUM(cost_micro_yen), 0) AS total FROM (SELECT cost_micro_yen FROM answer_usage_records WHERE tenant_id = ? UNION ALL SELECT cost_micro_yen FROM ai_usage_records WHERE tenant_id = ?)',
      )
      .get(TENANT_SAMPLE_KOBO, TENANT_SAMPLE_KOBO) as { total: number };

    await worker.scheduled({} as ScheduledController, createEnvironment(db, recordings), {} as ExecutionContext);

    const after = db
      .prepare(
        'SELECT COALESCE(SUM(cost_micro_yen), 0) AS total FROM (SELECT cost_micro_yen FROM answer_usage_records WHERE tenant_id = ? UNION ALL SELECT cost_micro_yen FROM ai_usage_records WHERE tenant_id = ?)',
      )
      .get(TENANT_SAMPLE_KOBO, TENANT_SAMPLE_KOBO) as { total: number };
    expect(await recordings.get('retention-old-key')).toBeNull();
    expect(await recordings.get('retention-recent-key')).toBeNull();
    expect(db.prepare('SELECT 1 FROM inquiries WHERE id = ?').get('retention-old')).toBeUndefined();
    expect(db.prepare('SELECT 1 FROM inquiries WHERE id = ?').get('retention-recent-inquiry')).not.toBeUndefined();
    expect(
      db
        .prepare('SELECT recording_storage_key FROM inquiry_calls WHERE inquiry_id = ?')
        .get('retention-recent-inquiry'),
    ).toEqual({ recording_storage_key: null });
    expect(after).toEqual(before);
    for (const table of [
      'inquiry_messages',
      'inquiry_handoffs',
      'inquiry_calls',
      'inquiry_call_consents',
      'inquiry_call_transcript_segments',
      'inquiry_error_reports',
    ]) {
      expect(
        db.prepare(`SELECT 1 FROM ${table} WHERE id LIKE 'retention-%' AND id NOT LIKE 'retention-recent%'`).get(),
      ).toBeUndefined();
    }
  });

  it('rejects a failed recording deletion, keeps that inquiry, and purges another tenant', async () => {
    const { db } = await createFixtureDatabase();
    const recordings = createInMemoryRecordingFileStore();
    const now = new Date();
    const old = new Date(now.getTime() - 100 * 86_400_000).toISOString();
    db.exec(`
      INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination) VALUES
        ('retention-failure-line', '${TENANT_SAMPLE_KOBO}', NULL, '{}', '', NULL), ('retention-other-line', '${TENANT_OTHER}', NULL, '{}', '', NULL);
      UPDATE tenants SET recording_retention_days = 30, transcript_retention_days = 365 WHERE id = '${TENANT_SAMPLE_KOBO}';
      UPDATE tenants SET recording_retention_days = 30, transcript_retention_days = 30 WHERE id = '${TENANT_OTHER}';
    `);
    insertPhoneInquiry(db, {
      id: 'retention-failed',
      tenantId: TENANT_SAMPLE_KOBO,
      lineId: 'retention-failure-line',
      createdAt: new Date(now.getTime() - 10 * 86_400_000).toISOString(),
      startedAt: old,
      key: 'retention-failed-key',
    });
    insertPhoneInquiry(db, {
      id: 'retention-other-old',
      tenantId: TENANT_OTHER,
      lineId: 'retention-other-line',
      createdAt: old,
      startedAt: old,
      key: 'retention-other-key',
    });
    await recordings.put('retention-failed-key', new Uint8Array([1]));
    await recordings.put('retention-other-key', new Uint8Array([2]));
    const deleting = recordings.delete.bind(recordings);
    recordings.delete = async (key) => {
      if (key === 'retention-failed-key') throw new Error('recording delete failed');
      await deleting(key);
    };

    await expect(
      worker.scheduled({} as ScheduledController, createEnvironment(db, recordings), {} as ExecutionContext),
    ).rejects.toThrow();
    expect(await recordings.get('retention-failed-key')).not.toBeNull();
    expect(db.prepare('SELECT 1 FROM inquiries WHERE id = ?').get('retention-failed')).not.toBeUndefined();
    expect(await recordings.get('retention-other-key')).toBeNull();
    expect(db.prepare('SELECT 1 FROM inquiries WHERE id = ?').get('retention-other-old')).toBeUndefined();
  });
});
