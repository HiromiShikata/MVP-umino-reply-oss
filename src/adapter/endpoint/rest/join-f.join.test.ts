import { describe, expect, it } from 'vitest';
import { tenantRetentionPurge } from '../../../domain/usecase/tenant/TenantRetentionPurge';
import { webCryptoPasswordHasher } from '../../crypto/WebCryptoPasswordHasher';
import { webCryptoRuntime } from '../../crypto/WebCryptoRuntime';
import { d1RetentionRepository } from '../../repository/d1/D1RetentionRepository';
import { nodeSqliteClient } from '../../repository/sqlite/NodeSqliteClient';
import { createApp } from './createApp';
import { createFixtureDatabase, ORG_PRODUCTION, SIGN_IN_EMAIL, signIn, TENANT_SAMPLE_KOBO } from './testing/AppFixture';
import { createInMemoryRecordingFileStore } from './testing/InMemoryRecordingFileStore';

const insertCall = (
  db: import('node:sqlite').DatabaseSync,
  input: { id: string; startedAt: string; recordingKey: string },
) => {
  db.prepare(
    "INSERT INTO inquiries (id, tenant_id, organization_id, channel, status, created_at, phone_line_id) VALUES (?, ?, ?, 'phone', 'closed', ?, ?)",
  ).run(input.id, TENANT_SAMPLE_KOBO, ORG_PRODUCTION, input.startedAt, 'join-f-line');
  db.prepare(
    'INSERT INTO inquiry_calls (id, inquiry_id, started_at, ended_at, recording_consent, transcript_consent, recording_storage_key) VALUES (?, ?, ?, ?, 1, 1, ?)',
  ).run(`${input.id}-call`, input.id, input.startedAt, input.startedAt, input.recordingKey);
};

describe('join-f recording deletion composition', () => {
  it('removes a phone recording from storage on inquiry deletion and on retention purge', async () => {
    const { db } = await createFixtureDatabase();
    db.exec(
      "INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination) VALUES ('join-f-line', 'tenant-sample-kobo', NULL, '{}', '', NULL);",
    );
    insertCall(db, { id: 'join-f-delete', startedAt: '2026-12-28T00:00:00.000Z', recordingKey: 'delete-key' });
    insertCall(db, { id: 'join-f-retention', startedAt: '2026-09-01T00:00:00.000Z', recordingKey: 'retention-key' });
    const recordings = createInMemoryRecordingFileStore();
    await recordings.put('delete-key', new Uint8Array([1]));
    await recordings.put('retention-key', new Uint8Array([2]));
    const sql = nodeSqliteClient(db);
    const runtime = webCryptoRuntime(() => new Date('2026-12-28T00:00:00.000Z'));
    const app = createApp({
      sql,
      runtime,
      passwordHasher: webCryptoPasswordHasher(1),
      secureCookies: false,
      publicBaseUrl: 'https://reply.example.test',
      inquiryServiceState: 'released',
      recordings,
    });
    const owner = await signIn(app, SIGN_IN_EMAIL.owner);
    const deleted = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/join-f-delete`, {
      method: 'DELETE',
      headers: { cookie: owner },
    });
    expect(deleted.status).toBe(204);
    expect(await recordings.get('delete-key')).toBeNull();
    expect(await recordings.get('retention-key')).not.toBeNull();

    await tenantRetentionPurge({ retentionRepository: d1RetentionRepository(sql), recordingFileStore: recordings })(
      '2026-12-28T00:00:00.000Z',
    );
    expect(await recordings.get('retention-key')).toBeNull();
  });
});
