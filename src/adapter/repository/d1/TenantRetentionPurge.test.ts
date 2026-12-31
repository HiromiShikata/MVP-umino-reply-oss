import { describe, expect, it } from 'vitest';
import { tenantRetentionPurge } from '../../../domain/usecase/tenant/TenantRetentionPurge';
import { createFixtureDatabase, TENANT_OTHER, TENANT_SAMPLE_KOBO } from '../../endpoint/rest/testing/AppFixture';
import { nodeSqliteClient } from '../sqlite/NodeSqliteClient';
import { d1RetentionRepository } from './D1RetentionRepository';

const NOW = '2026-12-28T00:00:00.000Z';

const createRecordingFileStore = (deletedKeys: string[] = []) => ({
  delete: async (storageKey: string) => {
    deletedKeys.push(storageKey);
  },
});

const setUp = async () => {
  const { db } = await createFixtureDatabase();
  db.exec(`
    INSERT INTO web_widgets (id, tenant_id, site_code, allowed_origins_json, accepting_state) VALUES
      ('widget-sample-kobo', '${TENANT_SAMPLE_KOBO}', 'site-sample-kobo', '[]', 'accepting'),
      ('widget-other', '${TENANT_OTHER}', 'site-other', '[]', 'accepting');
    INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination, greeting_text, recording_consent_text, transcript_consent_text) VALUES
      ('phone-sample-kobo', '${TENANT_SAMPLE_KOBO}', NULL, '{}', '', NULL, '', '', ''),
      ('phone-other', '${TENANT_OTHER}', NULL, '{}', '', NULL, '', '', '');
    UPDATE tenants SET transcript_retention_days = 60, recording_retention_days = 30 WHERE id = '${TENANT_OTHER}';
    INSERT INTO audit_logs (id, tenant_id, actor_user_id, action, target_type, target_id, result, occurred_at) VALUES
      ('audit-1', '${TENANT_SAMPLE_KOBO}', NULL, 'test', 'test', NULL, 'success', '2025-01-01T00:00:00.000Z');
  `);
  return db;
};

const insertWebInquiry = (
  db: import('node:sqlite').DatabaseSync,
  input: { id: string; tenantId: string; widgetId: string; createdAt: string },
) => {
  db.prepare(
    "INSERT INTO inquiries (id, tenant_id, organization_id, channel, web_widget_id, phone_line_id, status, created_at) VALUES (?, ?, NULL, 'web', ?, NULL, 'closed', ?)",
  ).run(input.id, input.tenantId, input.widgetId, input.createdAt);
  db.prepare(
    "INSERT INTO inquiry_messages (id, inquiry_id, sender, body, created_at) VALUES (?, ?, 'visitor', 'question', ?)",
  ).run(`${input.id}-message`, input.id, input.createdAt);
};

const insertPhoneCall = (
  db: import('node:sqlite').DatabaseSync,
  input: { id: string; tenantId: string; phoneLineId: string; startedAt: string; recordingKey: string | null },
) => {
  db.prepare(
    "INSERT INTO inquiries (id, tenant_id, organization_id, channel, web_widget_id, phone_line_id, status, created_at) VALUES (?, ?, NULL, 'phone', NULL, ?, 'closed', ?)",
  ).run(input.id, input.tenantId, input.phoneLineId, input.startedAt);
  db.prepare(
    'INSERT INTO inquiry_calls (id, inquiry_id, started_at, ended_at, recording_consent, transcript_consent, recording_storage_key) VALUES (?, ?, ?, ?, 1, 1, ?)',
  ).run(`${input.id}-call`, input.id, input.startedAt, input.startedAt, input.recordingKey);
  db.prepare(
    "INSERT INTO inquiry_call_transcript_segments (id, inquiry_call_id, start_offset_ms, text) VALUES (?, ?, 0, 'hello')",
  ).run(`${input.id}-segment`, `${input.id}-call`);
};

const exists = (db: import('node:sqlite').DatabaseSync, table: string, id: string): boolean =>
  db.prepare(`SELECT 1 AS found FROM ${table} WHERE id = ?`).get(id) !== undefined;

describe('tenantRetentionPurge with a fixed clock', () => {
  it("deletes an inquiry only when it is older than the tenant's transcript and inquiry retention", async () => {
    const db = await setUp();
    insertWebInquiry(db, {
      id: 'sample-kobo-on-cutoff',
      tenantId: TENANT_SAMPLE_KOBO,
      widgetId: 'widget-sample-kobo',
      createdAt: '2025-12-28T00:00:00.000Z',
    });
    insertWebInquiry(db, {
      id: 'sample-kobo-before-cutoff',
      tenantId: TENANT_SAMPLE_KOBO,
      widgetId: 'widget-sample-kobo',
      createdAt: '2025-12-27T23:59:59.999Z',
    });
    insertWebInquiry(db, {
      id: 'other-before-cutoff',
      tenantId: TENANT_OTHER,
      widgetId: 'widget-other',
      createdAt: '2026-10-28T23:59:59.999Z',
    });
    insertWebInquiry(db, {
      id: 'other-on-cutoff',
      tenantId: TENANT_OTHER,
      widgetId: 'widget-other',
      createdAt: '2026-10-29T00:00:00.000Z',
    });

    const result = await tenantRetentionPurge({
      retentionRepository: d1RetentionRepository(nodeSqliteClient(db)),
      recordingFileStore: createRecordingFileStore(),
    })(NOW);

    expect(result).toEqual({ deletedInquiries: 2, clearedRecordings: 0 });
    expect(exists(db, 'inquiries', 'sample-kobo-on-cutoff')).toBe(true);
    expect(exists(db, 'inquiries', 'sample-kobo-before-cutoff')).toBe(false);
    expect(exists(db, 'inquiries', 'other-before-cutoff')).toBe(false);
    expect(exists(db, 'inquiries', 'other-on-cutoff')).toBe(true);
  });

  it('removes the children of a deleted inquiry together with it', async () => {
    const db = await setUp();
    insertWebInquiry(db, {
      id: 'old',
      tenantId: TENANT_SAMPLE_KOBO,
      widgetId: 'widget-sample-kobo',
      createdAt: '2024-01-01T00:00:00.000Z',
    });

    await tenantRetentionPurge({
      retentionRepository: d1RetentionRepository(nodeSqliteClient(db)),
      recordingFileStore: createRecordingFileStore(),
    })(NOW);

    expect(exists(db, 'inquiry_messages', 'old-message')).toBe(false);
    expect(exists(db, 'inquiries', 'old')).toBe(false);
  });

  it("clears a recording once it is older than the tenant's recording retention and keeps the call row", async () => {
    const db = await setUp();
    insertPhoneCall(db, {
      id: 'call-kept',
      tenantId: TENANT_SAMPLE_KOBO,
      phoneLineId: 'phone-sample-kobo',
      startedAt: '2026-09-29T00:00:00.000Z',
      recordingKey: 'rec/kept',
    });
    insertPhoneCall(db, {
      id: 'call-cleared',
      tenantId: TENANT_SAMPLE_KOBO,
      phoneLineId: 'phone-sample-kobo',
      startedAt: '2026-09-28T23:59:59.999Z',
      recordingKey: 'rec/cleared',
    });

    const result = await tenantRetentionPurge({
      retentionRepository: d1RetentionRepository(nodeSqliteClient(db)),
      recordingFileStore: createRecordingFileStore(),
    })(NOW);

    expect(result.clearedRecordings).toBe(1);
    const cleared = db
      .prepare('SELECT recording_storage_key AS key FROM inquiry_calls WHERE inquiry_id = ?')
      .get('call-cleared') as { key: string | null };
    const kept = db
      .prepare('SELECT recording_storage_key AS key FROM inquiry_calls WHERE inquiry_id = ?')
      .get('call-kept') as { key: string | null };
    expect(cleared.key).toBeNull();
    expect(kept.key).toBe('rec/kept');
    expect(exists(db, 'inquiries', 'call-cleared')).toBe(true);
  });

  it("uses the other tenant's shorter recording retention of 30 days", async () => {
    const db = await setUp();
    insertPhoneCall(db, {
      id: 'other-call',
      tenantId: TENANT_OTHER,
      phoneLineId: 'phone-other',
      startedAt: '2026-11-27T23:59:59.999Z',
      recordingKey: 'rec/other',
    });

    const result = await tenantRetentionPurge({
      retentionRepository: d1RetentionRepository(nodeSqliteClient(db)),
      recordingFileStore: createRecordingFileStore(),
    })(NOW);

    expect(result.clearedRecordings).toBe(1);
  });

  it('leaves audit logs untouched and does nothing on a second run', async () => {
    const db = await setUp();
    insertWebInquiry(db, {
      id: 'old',
      tenantId: TENANT_SAMPLE_KOBO,
      widgetId: 'widget-sample-kobo',
      createdAt: '2024-01-01T00:00:00.000Z',
    });
    const purge = tenantRetentionPurge({
      retentionRepository: d1RetentionRepository(nodeSqliteClient(db)),
      recordingFileStore: createRecordingFileStore(),
    });

    await purge(NOW);
    const second = await purge(NOW);

    expect(second).toEqual({ deletedInquiries: 0, clearedRecordings: 0 });
    expect(exists(db, 'audit_logs', 'audit-1')).toBe(true);
  });
});
