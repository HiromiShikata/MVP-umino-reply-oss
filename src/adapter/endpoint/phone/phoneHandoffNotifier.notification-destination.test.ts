import type { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { nodeSqliteClient } from '../../repository/sqlite/NodeSqliteClient';
import {
  createFixtureApp,
  ORG_PRODUCTION,
  SIGN_IN_EMAIL,
  signIn,
  TENANT_SAMPLE_KOBO,
} from '../rest/testing/AppFixture';
import { phoneHandoffNotifier } from './phoneHandoffNotifier';

const runtime = {
  nowIso: () => '2026-12-30T00:00:00.000Z',
  newId: (() => {
    let index = 0;
    return () => `mail-${++index}`;
  })(),
  newSecret: () => 'secret',
  hashSecret: async (value: string) => value,
};
const webhookKey = 'fictional-webhook-key-12345678901234567890';

const insertHandoff = (db: DatabaseSync, suffix: string) => {
  db.prepare(
    'INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance) VALUES (?, ?, ?, ?, ?)',
  ).run(`phone-line-${suffix}`, TENANT_SAMPLE_KOBO, '+815000000000', '{}', '案内');
  db.prepare(
    'INSERT INTO inquiries (id, tenant_id, organization_id, channel, phone_line_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).run(
    `inquiry-phone-${suffix}`,
    TENANT_SAMPLE_KOBO,
    ORG_PRODUCTION,
    'phone',
    `phone-line-${suffix}`,
    'handoff',
    '2026-12-30T00:00:00.000Z',
  );
  db.prepare('INSERT INTO inquiry_handoffs (id, inquiry_id, reason, status) VALUES (?, ?, ?, ?)').run(
    `handoff-phone-${suffix}`,
    `inquiry-phone-${suffix}`,
    'ungrounded_answer',
    'waiting',
  );
};

describe('phoneHandoffNotifier notification destination exclusion', () => {
  it('skips an active destination email only when requested', async () => {
    const { app, db } = await createFixtureApp({
      phoneReceptionState: 'released',
      notificationWebhookKey: webhookKey,
      notificationFetch: async () => new Response(null, { status: 204 }),
    });
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/notification-destinations`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'email', name: 'Owner destination', emailAddress: 'staff@example.com' }),
    });
    expect(response.status).toBe(201);
    insertHandoff(db, 'skip');
    await phoneHandoffNotifier({
      sql: nodeSqliteClient(db),
      runtime,
      publicBaseUrl: 'https://reply.example.test',
    }).notify({
      tenantId: TENANT_SAMPLE_KOBO,
      inquiryId: 'inquiry-phone-skip',
      skipNotificationDestinationEmails: true,
    });
    expect(db.prepare('SELECT to_address FROM mail_outbox').all()).toEqual([{ to_address: 'owner@example.com' }]);
  });

  it('still sends the address when skipping is not requested', async () => {
    const { app, db } = await createFixtureApp({
      phoneReceptionState: 'released',
      notificationWebhookKey: webhookKey,
      notificationFetch: async () => new Response(null, { status: 204 }),
    });
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/notification-destinations`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'email', name: 'Owner destination', emailAddress: 'staff@example.com' }),
    });
    expect(response.status).toBe(201);
    insertHandoff(db, 'send');
    await phoneHandoffNotifier({
      sql: nodeSqliteClient(db),
      runtime,
      publicBaseUrl: 'https://reply.example.test',
    }).notify({ tenantId: TENANT_SAMPLE_KOBO, inquiryId: 'inquiry-phone-send' });
    expect(db.prepare('SELECT to_address FROM mail_outbox').all()).toEqual([
      { to_address: 'owner@example.com' },
      { to_address: 'staff@example.com' },
    ]);
  });
});
