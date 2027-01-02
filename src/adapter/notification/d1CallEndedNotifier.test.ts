import type { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import {
  createFixtureApp,
  ORG_PRODUCTION,
  SIGN_IN_EMAIL,
  signIn,
  TENANT_SAMPLE_KOBO,
} from '../endpoint/rest/testing/AppFixture';
import { nodeSqliteClient } from '../repository/sqlite/NodeSqliteClient';
import { d1CallEndedNotifier } from './d1CallEndedNotifier';

const webhookKey = 'fictional-webhook-key-12345678901234567890';

const addDestination = async (
  app: ReturnType<typeof import('../endpoint/rest/createApp').createApp>,
  cookie: string,
  input: Record<string, string>,
) => {
  const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/notification-destinations`, {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  expect(response.status).toBe(201);
  return ((await response.json()) as { destination: { id: string } }).destination.id;
};

const insertCall = (db: DatabaseSync, callId: string) => {
  db.prepare(
    'INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance) VALUES (?, ?, ?, ?, ?)',
  ).run(`line-${callId}`, TENANT_SAMPLE_KOBO, '+815000000000', '{}', '案内');
  db.prepare(
    'INSERT INTO inquiries (id, tenant_id, organization_id, channel, phone_line_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).run(callId, TENANT_SAMPLE_KOBO, ORG_PRODUCTION, 'phone', `line-${callId}`, 'closed', '2026-12-28T00:00:00.000Z');
  db.prepare(
    'INSERT INTO inquiry_calls (id, inquiry_id, started_at, ended_at, recording_consent, transcript_consent, caller_phone_number) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).run(callId, callId, '2026-12-28T00:00:00.000Z', '2026-12-28T00:01:00.000Z', 0, 0, '+816000000000');
  db.prepare(
    'INSERT INTO inquiry_call_receptions (inquiry_call_id, tenant_id, purpose, company_name, person_name, callback_phone_number, captured_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).run(callId, TENANT_SAMPLE_KOBO, '資料請求', '架空会社', '架空担当', '+815000000001', '2026-12-28T00:01:00.000Z');
};

describe('d1CallEndedNotifier', () => {
  it('creates every destination delivery and reports each row creation failure', async () => {
    const runCalls: string[] = [];
    const reported: unknown[] = [];
    const sql = {
      all: async <T>() => [{ id: 'destination-1' }, { id: 'destination-2' }, { id: 'destination-3' }] as T[],
      first: async <T>() => null as T | null,
      run: async (_statement: string, parameters: readonly (string | number | null)[]) => {
        const destinationId = parameters[3];
        if (typeof destinationId !== 'string') throw new Error('destination id is missing');
        runCalls.push(destinationId);
        if (destinationId !== 'destination-1') throw new Error(`failed ${destinationId}`);
      },
    };

    await d1CallEndedNotifier({
      sql,
      runtime: {
        nowIso: () => '2026-12-28T00:02:00.000Z',
        newId: (() => {
          let index = 0;
          return () => `delivery-${++index}`;
        })(),
        newSecret: () => 'secret',
        hashSecret: async (value: string) => value,
      },
      reportUnexpectedError: async (error) => {
        reported.push(error);
      },
    }).notify({ tenantId: 'tenant-sample', inquiryId: 'call-ended-1' });

    expect(runCalls).toEqual(['destination-1', 'destination-2', 'destination-3']);
    expect(reported).toHaveLength(2);
    expect(reported.map((error) => (error as Error).message)).toEqual(['failed destination-2', 'failed destination-3']);
  });

  it('creates one due delivery for every active REST destination and never sends', async () => {
    const { app, db } = await createFixtureApp({
      phoneReceptionState: 'released',
      notificationWebhookKey: webhookKey,
      notificationFetch: async () => new Response(null, { status: 204 }),
    });
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    await addDestination(app, cookie, { kind: 'email', name: 'Email', emailAddress: 'notice@example.com' });
    const stoppedId = await addDestination(app, cookie, {
      kind: 'email',
      name: 'Stopped',
      emailAddress: 'stopped@example.com',
    });
    await addDestination(app, cookie, {
      kind: 'slack',
      name: 'Slack',
      webhookUrl: 'https://hooks.slack.com/services/T000/B000/fictional',
    });
    const state = await app.request(
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/notification-destinations/${stoppedId}/state`,
      {
        method: 'PUT',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ state: 'stopped' }),
      },
    );
    expect(state.status).toBe(200);
    insertCall(db, 'call-ended-1');
    const runtime = {
      nowIso: () => '2026-12-28T00:02:00.000Z',
      newId: () => 'delivery-1',
      newSecret: () => 'secret',
      hashSecret: async (value: string) => value,
    };
    await d1CallEndedNotifier({ sql: nodeSqliteClient(db), runtime }).notify({
      tenantId: TENANT_SAMPLE_KOBO,
      inquiryId: 'call-ended-1',
    });
    expect(
      db
        .prepare(
          'SELECT destination_id, state, attempt_count, next_attempt_at FROM notification_deliveries ORDER BY destination_id',
        )
        .all(),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ state: 'pending', attempt_count: 0, next_attempt_at: '2026-12-28T00:02:00.000Z' }),
      ]),
    );
    expect((db.prepare('SELECT COUNT(*) AS count FROM notification_deliveries').get() as { count: number }).count).toBe(
      1,
    );
  });

  it('is idempotent for the same call and destination', async () => {
    const { app, db } = await createFixtureApp({
      phoneReceptionState: 'released',
      notificationWebhookKey: webhookKey,
      notificationFetch: async () => new Response(null, { status: 204 }),
    });
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    await addDestination(app, cookie, { kind: 'email', name: 'Email', emailAddress: 'notice@example.com' });
    insertCall(db, 'call-idempotent');
    const runtime = {
      nowIso: () => '2026-12-28T00:02:00.000Z',
      newId: (() => {
        let index = 0;
        return () => `delivery-${++index}`;
      })(),
      newSecret: () => 'secret',
      hashSecret: async (value: string) => value,
    };
    const notifier = d1CallEndedNotifier({ sql: nodeSqliteClient(db), runtime });
    await notifier.notify({ tenantId: TENANT_SAMPLE_KOBO, inquiryId: 'call-idempotent' });
    await notifier.notify({ tenantId: TENANT_SAMPLE_KOBO, inquiryId: 'call-idempotent' });
    expect((db.prepare('SELECT COUNT(*) AS count FROM notification_deliveries').get() as { count: number }).count).toBe(
      1,
    );
  });
});
