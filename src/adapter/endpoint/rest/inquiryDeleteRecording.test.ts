import { afterEach, describe, expect, it, vi } from 'vitest';
import { inquiryRecordingStorageKey } from '../../../domain/policy/InquiryRecordingStorageKey';
import {
  createFixtureApp,
  ORG_PRODUCTION,
  ORG_SALES,
  SIGN_IN_EMAIL,
  signIn,
  TENANT_SAMPLE_KOBO,
} from './testing/AppFixture';

const inquiryPath = (inquiryId: string) => `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/${inquiryId}`;

const seedPhoneInquiry = (
  db: Awaited<ReturnType<typeof createFixtureApp>>['db'],
  inquiryId: string,
  organizationId = ORG_PRODUCTION,
) => {
  db.prepare(
    'INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance) VALUES (?, ?, ?, ?, ?)',
  ).run(`${inquiryId}-line`, TENANT_SAMPLE_KOBO, '09000000000', '{}', '案内');
  db.prepare(
    "INSERT INTO inquiries (id, tenant_id, organization_id, channel, phone_line_id, status, created_at) VALUES (?, ?, ?, 'phone', ?, 'open', ?)",
  ).run(inquiryId, TENANT_SAMPLE_KOBO, organizationId, `${inquiryId}-line`, '2026-12-29T00:00:00.000Z');
  db.prepare(
    "INSERT INTO inquiry_messages (id, inquiry_id, sender, body, created_at) VALUES (?, ?, 'visitor', ?, ?), (?, ?, 'ai', ?, ?)",
  ).run(
    `${inquiryId}-visitor`,
    inquiryId,
    '質問',
    '2026-12-29T00:00:01.000Z',
    `${inquiryId}-ai`,
    inquiryId,
    '回答',
    '2026-12-29T00:00:02.000Z',
  );
  db.prepare(
    'INSERT INTO inquiry_calls (id, inquiry_id, started_at, ended_at, recording_consent, transcript_consent, recording_storage_key) VALUES (?, ?, ?, ?, 1, 1, ?)',
  ).run(`${inquiryId}-call`, inquiryId, '2026-12-29T00:00:03.000Z', '2026-12-29T00:01:03.000Z', null);
};

describe('inquiry deletion and recordings', () => {
  afterEach(() => vi.restoreAllMocks());
  it('deletes the recording object and inquiry rows together', async () => {
    const { app, db, recordings } = await createFixtureApp();
    const inquiryId = 'delete-recorded';
    seedPhoneInquiry(db, inquiryId);
    const storageKey = inquiryRecordingStorageKey({ tenantId: TENANT_SAMPLE_KOBO, inquiryId });
    await recordings.put(storageKey, new Uint8Array([1, 2, 3]));
    db.prepare('UPDATE inquiry_calls SET recording_storage_key = ? WHERE inquiry_id = ?').run(storageKey, inquiryId);

    const response = await app.request(inquiryPath(inquiryId), {
      method: 'DELETE',
      headers: { cookie: await signIn(app, SIGN_IN_EMAIL.owner) },
    });

    expect(response.status).toBe(204);
    expect(await recordings.get(storageKey)).toBeNull();
    expect(db.prepare('SELECT id FROM inquiries WHERE id = ?').get(inquiryId)).toBeUndefined();
    expect(db.prepare('SELECT id FROM inquiry_messages WHERE inquiry_id = ?').all(inquiryId)).toEqual([]);
    expect(db.prepare('SELECT id FROM inquiry_calls WHERE inquiry_id = ?').get(inquiryId)).toBeUndefined();
  });

  it('deletes call consents when deleting a phone inquiry with a recording', async () => {
    const { app, db, recordings } = await createFixtureApp();
    const inquiryId = 'delete-recorded-with-consents';
    const callId = `${inquiryId}-call`;
    seedPhoneInquiry(db, inquiryId);
    db.prepare(
      'INSERT INTO inquiry_call_consents (id, inquiry_call_id, consent_type, granted, occurred_at) VALUES (?, ?, ?, ?, ?), (?, ?, ?, ?, ?)',
    ).run(
      `${inquiryId}-recording-consent`,
      callId,
      'recording',
      1,
      '2026-12-29T00:00:03.000Z',
      `${inquiryId}-transcript-consent`,
      callId,
      'transcript',
      1,
      '2026-12-29T00:00:04.000Z',
    );
    const storageKey = inquiryRecordingStorageKey({ tenantId: TENANT_SAMPLE_KOBO, inquiryId });
    await recordings.put(storageKey, new Uint8Array([7, 8, 9]));
    db.prepare('UPDATE inquiry_calls SET recording_storage_key = ? WHERE inquiry_id = ?').run(storageKey, inquiryId);

    const response = await app.request(inquiryPath(inquiryId), {
      method: 'DELETE',
      headers: { cookie: await signIn(app, SIGN_IN_EMAIL.owner) },
    });

    expect(response.status).toBe(204);
    expect(await recordings.get(storageKey)).toBeNull();
    expect(db.prepare('SELECT id FROM inquiry_call_consents WHERE inquiry_call_id = ?').all(callId)).toEqual([]);
  });

  it('keeps the inquiry when deleting its recording fails', async () => {
    const { app, db, recordings } = await createFixtureApp();
    const inquiryId = 'delete-recording-fails';
    seedPhoneInquiry(db, inquiryId);
    const storageKey = inquiryRecordingStorageKey({ tenantId: TENANT_SAMPLE_KOBO, inquiryId });
    await recordings.put(storageKey, new Uint8Array([4, 5, 6]));
    db.prepare('UPDATE inquiry_calls SET recording_storage_key = ? WHERE inquiry_id = ?').run(storageKey, inquiryId);
    recordings.delete = async () => {
      throw new Error('recording store unavailable');
    };

    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const response = await app.request(inquiryPath(inquiryId), { method: 'DELETE', headers: { cookie } });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { message: '問い合わせの録音を削除できませんでした。' } });
    expect(error).toHaveBeenCalled();
    expect(db.prepare('SELECT id FROM inquiries WHERE id = ?').get(inquiryId)).toEqual({ id: inquiryId });
    expect(db.prepare('SELECT id FROM inquiry_calls WHERE inquiry_id = ?').get(inquiryId)).toBeDefined();
    expect(
      db.prepare("SELECT action FROM audit_logs WHERE action = 'inquiry.delete' AND result = 'success'").all(),
    ).toEqual([]);
    expect((await app.request(inquiryPath(inquiryId), { headers: { cookie } })).status).toBe(200);
  });

  it("returns not found without touching an inquiry outside the user's visibility", async () => {
    const { app, db, recordings } = await createFixtureApp();
    const inquiryId = 'delete-unviewable';
    seedPhoneInquiry(db, inquiryId, ORG_SALES);
    db.prepare('INSERT INTO role_permissions (role_id, permission) VALUES (?, ?)').run(
      'role-staff',
      'CallRecordManagement',
    );
    const storageKey = inquiryRecordingStorageKey({ tenantId: TENANT_SAMPLE_KOBO, inquiryId });
    await recordings.put(storageKey, new Uint8Array([9]));
    db.prepare('UPDATE inquiry_calls SET recording_storage_key = ? WHERE inquiry_id = ?').run(storageKey, inquiryId);
    const response = await app.request(inquiryPath(inquiryId), {
      method: 'DELETE',
      headers: { cookie: await signIn(app, SIGN_IN_EMAIL.staff) },
    });
    expect(response.status).toBe(404);
    expect(await recordings.get(storageKey)).toEqual(new Uint8Array([9]));
    expect(db.prepare('SELECT id FROM inquiries WHERE id = ?').get(inquiryId)).toEqual({ id: inquiryId });
  });

  it('deletes an inquiry without a recording without calling the store', async () => {
    const { app, db, recordings } = await createFixtureApp();
    const inquiryId = 'delete-without-recording';
    seedPhoneInquiry(db, inquiryId);
    let deleteCalls = 0;
    recordings.delete = async () => {
      deleteCalls += 1;
    };

    const response = await app.request(inquiryPath(inquiryId), {
      method: 'DELETE',
      headers: { cookie: await signIn(app, SIGN_IN_EMAIL.owner) },
    });

    expect(response.status).toBe(204);
    expect(deleteCalls).toBe(0);
  });

  it('keeps AI usage cost records without an inquiry reference when deleting a phone inquiry', async () => {
    const { app, db } = await createFixtureApp();
    const inquiryId = 'delete-with-ai-usage-cost';
    seedPhoneInquiry(db, inquiryId);
    db.prepare(
      'INSERT INTO ai_usage_records (id, tenant_id, inquiry_id, occurred_at, cost_micro_yen) VALUES (?, ?, ?, ?, ?)',
    ).run('cost-delete-with-inquiry', TENANT_SAMPLE_KOBO, inquiryId, '2026-12-29T00:02:00.000Z', 1234567);

    const response = await app.request(inquiryPath(inquiryId), {
      method: 'DELETE',
      headers: { cookie: await signIn(app, SIGN_IN_EMAIL.owner) },
    });

    expect(response.status).toBe(204);
    expect(db.prepare('SELECT id FROM inquiries WHERE id = ?').get(inquiryId)).toBeUndefined();
    expect(db.prepare('SELECT id FROM inquiry_messages WHERE inquiry_id = ?').all(inquiryId)).toEqual([]);
    expect(db.prepare('SELECT id FROM inquiry_calls WHERE inquiry_id = ?').get(inquiryId)).toBeUndefined();
    expect(
      db
        .prepare('SELECT inquiry_id, cost_micro_yen FROM ai_usage_records WHERE id = ?')
        .get('cost-delete-with-inquiry'),
    ).toEqual({ inquiry_id: null, cost_micro_yen: 1234567 });
  });
});
