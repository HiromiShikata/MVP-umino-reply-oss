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
import { deliverDueNotifications } from './deliverDueNotifications';

const webhookKey = 'fictional-webhook-key-12345678901234567890';
const publicBaseUrl = 'https://reply.example.test';

type DestinationInput = Record<string, string>;

const addDestination = async (
  app: ReturnType<typeof import('../endpoint/rest/createApp').createApp>,
  cookie: string,
  input: DestinationInput,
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
  db.prepare(
    'INSERT INTO inquiry_call_transcript_segments (id, inquiry_call_id, start_offset_ms, text) VALUES (?, ?, ?, ?)',
  ).run(`segment-${callId}`, callId, 0, 'spoken text must not be sent');
};

const runtimeClock = (initial = '2026-12-28T00:02:00.000Z') => {
  let now = new Date(initial);
  return {
    nowIso: () => now.toISOString(),
    advanceMinutes: (minutes: number) => {
      now = new Date(now.getTime() + minutes * 60_000);
    },
    newId: (() => {
      let index = 0;
      return () => `delivery-${++index}`;
    })(),
    newSecret: () => 'secret',
    hashSecret: async (value: string) => value,
  };
};

const prepareCall = async (callId: string, destinationInputs: DestinationInput[]) => {
  const { app, db } = await createFixtureApp({
    phoneReceptionState: 'released',
    notificationWebhookKey: webhookKey,
    notificationFetch: async () => new Response(null, { status: 204 }),
  });
  const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
  for (const input of destinationInputs) await addDestination(app, cookie, input);
  insertCall(db, callId);
  const runtime = runtimeClock();
  await d1CallEndedNotifier({ sql: nodeSqliteClient(db), runtime }).notify({
    tenantId: TENANT_SAMPLE_KOBO,
    inquiryId: callId,
  });
  return { app, db, runtime, cookie };
};

describe('deliverDueNotifications', () => {
  it('delivers all four kinds exactly once with the six labelled items and call URL, without transcript text', async () => {
    const { app, db, runtime, cookie } = await prepareCall('call-all-kinds', [
      { kind: 'email', name: 'Email', emailAddress: 'notice@example.com' },
      { kind: 'slack', name: 'Slack', webhookUrl: 'https://hooks.slack.com/services/T000/B000/fictional' },
      { kind: 'teams', name: 'Teams', webhookUrl: 'https://flow.logic.azure.com/fictional' },
      { kind: 'google_chat', name: 'Google Chat', webhookUrl: 'https://chat.googleapis.com/v1/spaces/fictional' },
    ]);
    const requests: Request[] = [];
    const sent: { kind: string; to: string; subject: string; body: string }[] = [];
    const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      requests.push(new Request(input, init));
      return new Response(null, { status: 204 });
    };
    await deliverDueNotifications({
      sql: nodeSqliteClient(db),
      runtime,
      mail: {
        send: async (message) => {
          sent.push(message);
        },
      },
      fetch,
      webhookKey,
      publicBaseUrl,
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ kind: 'callNotification', to: 'notice@example.com' });
    const payloads = await Promise.all(
      requests.map(async (request) => ({ request, body: (await request.clone().json()) as Record<string, unknown> })),
    );
    expect(payloads).toHaveLength(3);
    expect(requests.every((request) => request.method === 'POST' && request.redirect === 'manual')).toBe(true);
    const required = [
      '用件',
      '会社名',
      'お名前',
      '折り返し先',
      '発信番号',
      '時刻',
      `${publicBaseUrl}/calls/call-all-kinds`,
    ];
    expect(
      required.every(
        (item) => sent[0]?.body.includes(item) || payloads.some(({ body }) => JSON.stringify(body).includes(item)),
      ),
    ).toBe(true);
    expect(sent[0]?.body).not.toContain('spoken text must not be sent');
    expect(JSON.stringify(payloads)).not.toContain('spoken text must not be sent');
    expect(payloads.find(({ body }) => body.mrkdwn === false)?.body).toMatchObject({ mrkdwn: false });
    const teams = payloads.find(({ body }) => Array.isArray(body.attachments));
    expect(teams?.body.attachments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          content: expect.objectContaining({
            body: expect.arrayContaining([expect.objectContaining({ type: 'RichTextBlock' })]),
          }),
        }),
      ]),
    );
    expect(payloads.find(({ body }) => Object.keys(body).length === 1)?.body).toHaveProperty('text');
    expect(
      (
        db
          .prepare('SELECT text FROM inquiry_call_transcript_segments WHERE inquiry_call_id = ?')
          .get('call-all-kinds') as { text: string }
      ).text,
    ).toBe('spoken text must not be sent');
    expect(
      (
        db.prepare("SELECT COUNT(*) AS count FROM notification_deliveries WHERE state = 'delivered'").get() as {
          count: number;
        }
      ).count,
    ).toBe(4);
    const listed = await app.request(
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/notification-deliveries?limit=20&offset=0`,
      { headers: { cookie } },
    );
    expect(listed.status).toBe(200);
    expect(((await listed.json()) as { deliveries: { state: string }[] }).deliveries).toHaveLength(4);
  });

  it('continues after one destination fails and retries it exactly six attempts before failing', async () => {
    const { db, runtime } = await prepareCall('call-retry', [
      { kind: 'email', name: 'Email', emailAddress: 'notice@example.com' },
      { kind: 'slack', name: 'Slack', webhookUrl: 'https://hooks.slack.com/services/T000/B000/failing' },
      { kind: 'teams', name: 'Teams', webhookUrl: 'https://flow.logic.azure.com/fictional' },
      { kind: 'google_chat', name: 'Google Chat', webhookUrl: 'https://chat.googleapis.com/v1/spaces/fictional' },
    ]);
    let attempts = 0;
    const fetch = async (input: RequestInfo | URL) => {
      if (String(input).includes('/failing')) {
        attempts += 1;
        return new Response(null, { status: 503 });
      }
      return new Response(null, { status: 204 });
    };
    const sent: string[] = [];
    const deliver = () =>
      deliverDueNotifications({
        sql: nodeSqliteClient(db),
        runtime,
        mail: {
          send: async ({ to }) => {
            sent.push(to);
          },
        },
        fetch,
        webhookKey,
        publicBaseUrl,
      });
    await deliver();
    for (const minutes of [1, 2, 5, 15, 30]) {
      runtime.advanceMinutes(minutes);
      await deliver();
    }
    expect(attempts).toBe(6);
    expect(sent).toEqual(['notice@example.com']);
    expect(
      (
        db
          .prepare(
            "SELECT state, attempt_count, failure FROM notification_deliveries WHERE destination_id = (SELECT id FROM notification_destinations WHERE name = 'Slack')",
          )
          .get() as { state: string; attempt_count: number; failure: string }
      ).state,
    ).toBe('failed');
    expect(
      db
        .prepare(
          "SELECT attempt_count, failure FROM notification_deliveries WHERE destination_id = (SELECT id FROM notification_destinations WHERE name = 'Slack')",
        )
        .get() as { attempt_count: number; failure: string },
    ).toEqual({ attempt_count: 6, failure: 'http_503' });
    await deliver();
    expect(attempts).toBe(6);
  });

  it('sends one time under concurrent delivery and marks stopped pending work failed', async () => {
    const { app, db, runtime, cookie } = await prepareCall('call-concurrent', [
      { kind: 'email', name: 'Email', emailAddress: 'notice@example.com' },
      { kind: 'slack', name: 'Slack', webhookUrl: 'https://hooks.slack.com/services/T000/B000/fictional' },
      { kind: 'teams', name: 'Teams', webhookUrl: 'https://flow.logic.azure.com/fictional' },
      { kind: 'google_chat', name: 'Google Chat', webhookUrl: 'https://chat.googleapis.com/v1/spaces/fictional' },
    ]);
    const slack = db.prepare("SELECT id FROM notification_destinations WHERE name = 'Slack'").get() as { id: string };
    const stopped = await app.request(
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/notification-destinations/${slack.id}/state`,
      {
        method: 'PUT',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ state: 'stopped' }),
      },
    );
    expect(stopped.status).toBe(200);
    let sends = 0;
    const fetch = async () => {
      sends += 1;
      return new Response(null, { status: 204 });
    };
    const input = {
      sql: nodeSqliteClient(db),
      runtime,
      mail: { send: async () => undefined },
      fetch,
      webhookKey,
      publicBaseUrl,
    };
    await Promise.all([deliverDueNotifications(input), deliverDueNotifications(input)]);
    expect(sends).toBe(2);
    expect(
      db.prepare('SELECT state, failure FROM notification_deliveries WHERE destination_id = ?').get(slack.id) as {
        state: string;
        failure: string;
      },
    ).toEqual({ state: 'failed', failure: 'destination_stopped' });
  });

  it('cascades deliveries when the inquiry call is deleted', async () => {
    const { db } = await prepareCall('call-delete', [
      { kind: 'email', name: 'Email', emailAddress: 'notice@example.com' },
    ]);
    db.prepare('DELETE FROM inquiry_call_receptions WHERE inquiry_call_id = ?').run('call-delete');
    db.prepare('DELETE FROM inquiry_call_transcript_segments WHERE inquiry_call_id = ?').run('call-delete');
    db.prepare('DELETE FROM inquiry_calls WHERE id = ?').run('call-delete');
    expect((db.prepare('SELECT COUNT(*) AS count FROM notification_deliveries').get() as { count: number }).count).toBe(
      0,
    );
  });
});
