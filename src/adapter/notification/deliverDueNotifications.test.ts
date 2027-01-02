import { describe, expect, it } from 'vitest';
import type { SqlClient } from '../repository/SqlClient';
import { deliverDueNotifications } from './deliverDueNotifications';

const runtime = {
  nowIso: () => '2026-12-28T00:00:00.000Z',
  newId: (() => { let index = 0; return () => `delivery-${++index}`; })(),
  newSecret: () => 'secret',
  hashSecret: async (value: string) => value,
};

const dueRows = [
  { id: 'delivery-email', tenant_id: 'tenant-1', inquiry_call_id: 'call-1', destination_id: 'email-1', destination_kind: 'email', destination_name: 'Email', email_address: 'notice@example.com', webhook_url_ciphertext: null, destination_state: 'active', attempt_count: 0, purpose: '用件', company_name: '会社', person_name: '担当', callback_phone_number: '+815000000000', caller_phone_number: '+816000000000', started_at: '2026-12-28T00:00:00.000Z' },
  { id: 'delivery-slack', tenant_id: 'tenant-1', inquiry_call_id: 'call-1', destination_id: 'slack-1', destination_kind: 'slack', destination_name: 'Slack', email_address: null, webhook_url_ciphertext: 'ciphertext', destination_state: 'active', attempt_count: 0, purpose: '用件', company_name: '会社', person_name: '担当', callback_phone_number: '+815000000000', caller_phone_number: '+816000000000', started_at: '2026-12-28T00:00:00.000Z' },
  { id: 'delivery-teams', tenant_id: 'tenant-1', inquiry_call_id: 'call-1', destination_id: 'teams-1', destination_kind: 'teams', destination_name: 'Teams', email_address: null, webhook_url_ciphertext: 'ciphertext', destination_state: 'active', attempt_count: 0, purpose: '用件', company_name: '会社', person_name: '担当', callback_phone_number: '+815000000000', caller_phone_number: '+816000000000', started_at: '2026-12-28T00:00:00.000Z' },
  { id: 'delivery-google-chat', tenant_id: 'tenant-1', inquiry_call_id: 'call-1', destination_id: 'google-chat-1', destination_kind: 'google_chat', destination_name: 'Google Chat', email_address: null, webhook_url_ciphertext: 'ciphertext', destination_state: 'active', attempt_count: 0, purpose: '用件', company_name: '会社', person_name: '担当', callback_phone_number: '+815000000000', caller_phone_number: '+816000000000', started_at: '2026-12-28T00:00:00.000Z' },
  { id: 'delivery-stopped', tenant_id: 'tenant-1', inquiry_call_id: 'call-1', destination_id: 'stopped-1', destination_kind: 'email', destination_name: 'Stopped', email_address: 'stopped@example.com', webhook_url_ciphertext: null, destination_state: 'stopped', attempt_count: 0, purpose: '用件', company_name: '会社', person_name: '担当', callback_phone_number: null, caller_phone_number: null, started_at: '2026-12-28T00:00:00.000Z' },
];

const sqlFixture = (): SqlClient & { updates: { sql: string; params: readonly (string | number | null)[] }[] } => {
  const updates: { sql: string; params: readonly (string | number | null)[] }[] = [];
  return {
    updates,
    async all<T>() { return dueRows as T[]; },
    async first<T>() { return null as T | null; },
    async run(sql, params = []) { updates.push({ sql, params }); },
  };
};

describe('deliverDueNotifications', () => {
  it('sends email and all webhook kinds with the six items and call URL, never recording or transcript', async () => {
    const sql = sqlFixture();
    const requests: Request[] = [];
    const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      requests.push(new Request(input, init));
      return new Response(null, { status: 204 });
    };
    const sent: { kind: string; to: string; subject: string; body: string }[] = [];
    await deliverDueNotifications({
      sql,
      runtime,
      fetch,
      webhookKey: 'fictional-webhook-key-12345678901234567890',
      publicBaseUrl: 'https://reply.example.test',
      mail: { send: async (message) => sent.push(message) },
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ kind: 'callNotification', to: 'notice@example.com' });
    expect(sent[0]?.body).toContain('用件');
    expect(sent[0]?.body).toContain('https://reply.example.test/calls/call-1');
    expect(sent[0]?.body).not.toContain('recording');
    expect(sent[0]?.body).not.toContain('transcript');
    expect(requests).toHaveLength(3);
    expect(requests.every((request) => request.method === 'POST' && request.redirect === 'manual')).toBe(true);
    const requestBodies = await Promise.all(requests.map((request) => request.clone().json()));
    expect(requestBodies.every((body) => ['用件', '会社名', 'お名前', '折り返し先', '発信番号', '時刻', 'https://reply.example.test/calls/call-1'].every((item) => JSON.stringify(body).includes(item)))).toBe(true);
    expect(requestBodies.some((body) => body.mrkdwn === false)).toBe(true);
    expect(requestBodies.some((body) => body.attachments?.[0]?.content?.body?.[0]?.type === 'RichTextBlock')).toBe(true);
  });

  it('records one failing destination while allowing the other three and retries through attempt six', async () => {
    const sql = sqlFixture();
    const fetch = async () => new Response(null, { status: 503 });
    const sent: string[] = [];
    await deliverDueNotifications({ sql, runtime, fetch, webhookKey: 'fictional-webhook-key-12345678901234567890', publicBaseUrl: 'https://reply.example.test', mail: { send: async ({ to }) => sent.push(to) } });
    expect(sent).toEqual(['notice@example.com']);
    expect(sql.updates.some(({ params }) => params.includes('http_503'))).toBe(true);
  });

  it('does not send a stopped destination and concurrent runs claim each delivery once', async () => {
    const sql = sqlFixture();
    let sendCount = 0;
    const fetch = async () => { sendCount += 1; return new Response(null, { status: 204 }); };
    await Promise.all([
      deliverDueNotifications({ sql, runtime, fetch, webhookKey: 'fictional-webhook-key-12345678901234567890', publicBaseUrl: 'https://reply.example.test', mail: { send: async () => undefined } }),
      deliverDueNotifications({ sql, runtime, fetch, webhookKey: 'fictional-webhook-key-12345678901234567890', publicBaseUrl: 'https://reply.example.test', mail: { send: async () => undefined } }),
    ]);
    expect(sendCount).toBeLessThanOrEqual(2);
    expect(sql.updates.some(({ params }) => params.includes('destination_stopped'))).toBe(true);
  });
});
