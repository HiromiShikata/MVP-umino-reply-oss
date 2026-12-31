import type { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import type { CallListResponse, CallSummary, CallTranscriptResponse } from '../../../contract/v1/dto';
import { inquiryRecordingStorageKey } from '../../../domain/policy/InquiryRecordingStorageKey';
import type { RecordingFileStore } from '../../../domain/usecase/adapter-interface/RecordingFileStore';
import {
  createFixtureApp,
  ORG_HQ,
  ORG_PRODUCTION,
  SIGN_IN_EMAIL,
  signIn,
  TENANT_SAMPLE_KOBO,
} from './testing/AppFixture';

const RECORDED = 'inq-recorded';
const TRANSCRIPT_ONLY = 'inq-transcript';
const HQ_CALL = 'inq-hq';
const RECORDING_BYTES = new Uint8Array([255, 254, 1, 2, 3]);

const seedCalls = async (db: DatabaseSync, recordings: RecordingFileStore) => {
  db.exec(`
    INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination)
      VALUES ('line-1', '${TENANT_SAMPLE_KOBO}', '+15550100001', '{"open":"09:00","close":"22:00"}', 'ただいま受付時間外です。', NULL);
    INSERT INTO role_permissions (role_id, permission) VALUES ('role-staff', 'CallRecordManagement');
    INSERT INTO inquiries (id, tenant_id, organization_id, channel, phone_line_id, status, created_at) VALUES
      ('${RECORDED}', '${TENANT_SAMPLE_KOBO}', '${ORG_PRODUCTION}', 'phone', 'line-1', 'answered', '2026-12-29T03:00:00.000Z'),
      ('${TRANSCRIPT_ONLY}', '${TENANT_SAMPLE_KOBO}', '${ORG_PRODUCTION}', 'phone', 'line-1', 'handoff', '2026-12-29T03:10:00.000Z'),
      ('${HQ_CALL}', '${TENANT_SAMPLE_KOBO}', '${ORG_HQ}', 'phone', 'line-1', 'answered', '2026-12-29T03:20:00.000Z');
    INSERT INTO inquiry_calls (id, inquiry_id, started_at, ended_at, recording_consent, transcript_consent, recording_storage_key) VALUES
      ('${RECORDED}', '${RECORDED}', '2026-12-29T03:00:00.000Z', '2026-12-29T03:01:10.000Z', 1, 0, NULL),
      ('${TRANSCRIPT_ONLY}', '${TRANSCRIPT_ONLY}', '2026-12-29T03:10:00.000Z', '2026-12-29T03:10:45.000Z', 0, 1, NULL),
      ('${HQ_CALL}', '${HQ_CALL}', '2026-12-29T03:20:00.000Z', NULL, 1, 1, NULL);
    INSERT INTO inquiry_handoffs (id, inquiry_id, reason, status) VALUES ('h-1', '${TRANSCRIPT_ONLY}', 'ungrounded_answer', 'waiting');
    INSERT INTO inquiry_call_transcript_segments (id, inquiry_call_id, start_offset_ms, text, speaker) VALUES
      ('s-2', '${TRANSCRIPT_ONLY}', 900, 'はい、わかりました', 'visitor'),
      ('s-1', '${TRANSCRIPT_ONLY}', 0, '営業電話はかかってきますか', 'visitor');
  `);
  const storageKey = inquiryRecordingStorageKey({ tenantId: TENANT_SAMPLE_KOBO, inquiryId: RECORDED });
  await recordings.put(storageKey, RECORDING_BYTES);
  db.prepare('UPDATE inquiry_calls SET recording_storage_key = ? WHERE id = ?').run(storageKey, RECORDED);
};

const auditRows = (db: DatabaseSync) =>
  db
    .prepare("SELECT action, target_id, result, actor_user_id FROM audit_logs WHERE action LIKE 'call.%' ORDER BY id")
    .all();

describe('call endpoints', () => {
  it('answers 401 without a session', async () => {
    const { app } = await createFixtureApp();
    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/calls`);
    expect(response.status).toBe(401);
  });

  it("answers 404 to another tenant's user, whatever the permission", async () => {
    const { app, db, recordings } = await createFixtureApp();
    await seedCalls(db, recordings);
    const cookie = await signIn(app, SIGN_IN_EMAIL.otherOwner);
    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/calls`, { headers: { cookie } });
    expect(response.status).toBe(404);
  });

  it('lists every call to the Owner, with what the call row and its handoff say', async () => {
    const { app, db, recordings } = await createFixtureApp();
    await seedCalls(db, recordings);
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/calls`, { headers: { cookie } });
    expect(response.status).toBe(200);
    const body = (await response.json()) as CallListResponse;
    expect(body.calls.map((call) => call.inquiryId)).toEqual([HQ_CALL, TRANSCRIPT_ONLY, RECORDED]);
    const transcriptOnly = body.calls.find((call) => call.inquiryId === TRANSCRIPT_ONLY) as CallSummary;
    expect(transcriptOnly).toMatchObject({
      status: 'handoff',
      handoffReason: 'ungrounded_answer',
      durationSeconds: 45,
      title: '営業電話はかかってきますか',
      hasRecording: false,
    });
    const recorded = body.calls.find((call) => call.inquiryId === RECORDED) as CallSummary;
    expect(recorded).toMatchObject({ status: 'answered', title: null, hasRecording: true, recordingConsent: true });
  });

  it('lists only the calls of viewable organizations to a staff member with the permission', async () => {
    const { app, db, recordings } = await createFixtureApp();
    await seedCalls(db, recordings);
    const cookie = await signIn(app, SIGN_IN_EMAIL.staff);
    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/calls`, { headers: { cookie } });
    const body = (await response.json()) as CallListResponse;
    expect(body.calls.map((call) => call.inquiryId)).toEqual([TRANSCRIPT_ONLY, RECORDED]);
  });

  it('answers an unviewable call as not found, not forbidden', async () => {
    const { app, db, recordings } = await createFixtureApp();
    await seedCalls(db, recordings);
    const cookie = await signIn(app, SIGN_IN_EMAIL.staff);
    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/calls/${HQ_CALL}`, {
      headers: { cookie },
    });
    expect(response.status).toBe(404);
  });

  it('returns the transcript in offset order and writes a view entry to the audit log', async () => {
    const { app, db, recordings } = await createFixtureApp();
    await seedCalls(db, recordings);
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/calls/${TRANSCRIPT_ONLY}/transcript`, {
      headers: { cookie },
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as CallTranscriptResponse;
    expect(body.segments.map((segment) => segment.text)).toEqual(['営業電話はかかってきますか', 'はい、わかりました']);
    expect(auditRows(db)).toEqual([
      expect.objectContaining({ action: 'call.transcript.view', target_id: TRANSCRIPT_ONLY, result: 'success' }),
    ]);
  });

  it('plays the recording inline and writes a play entry to the audit log', async () => {
    const { app, db, recordings } = await createFixtureApp();
    await seedCalls(db, recordings);
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/calls/${RECORDED}/recording`, {
      headers: { cookie },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('audio/wav');
    expect(response.headers.get('content-disposition')).toBeNull();
    const wav = new Uint8Array(await response.arrayBuffer());
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF');
    expect(wav.length).toBe(44 + RECORDING_BYTES.length * 2);
    expect(auditRows(db)).toEqual([
      expect.objectContaining({ action: 'call.recording.play', target_id: RECORDED, result: 'success' }),
    ]);
  });

  it('downloads the recording as an attachment and writes a download entry to the audit log', async () => {
    const { app, db, recordings } = await createFixtureApp();
    await seedCalls(db, recordings);
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/calls/${RECORDED}/recording?download=1`, {
      headers: { cookie },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-disposition')).toBe(`attachment; filename="${RECORDED}.wav"`);
    expect(auditRows(db)).toEqual([
      expect.objectContaining({ action: 'call.recording.download', target_id: RECORDED, result: 'success' }),
    ]);
  });

  it.each([
    { name: 'a call without a recording', path: `${TRANSCRIPT_ONLY}/recording` },
    { name: 'an unviewable call', path: `${HQ_CALL}/recording` },
  ])('answers $name as not found and leaves no audit entry', async ({ path }) => {
    const { app, db, recordings } = await createFixtureApp();
    await seedCalls(db, recordings);
    const cookie = await signIn(app, SIGN_IN_EMAIL.staff);
    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/calls/${path}`, { headers: { cookie } });
    expect(response.status).toBe(404);
    expect(auditRows(db)).toEqual([]);
  });

  it('returns no call content to a staff member for a recording outside the viewable organizations', async () => {
    const { app, db, recordings } = await createFixtureApp();
    await seedCalls(db, recordings);
    const cookie = await signIn(app, SIGN_IN_EMAIL.staff);
    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/calls/${HQ_CALL}/transcript`, {
      headers: { cookie },
    });
    expect(response.status).toBe(404);
  });
});
