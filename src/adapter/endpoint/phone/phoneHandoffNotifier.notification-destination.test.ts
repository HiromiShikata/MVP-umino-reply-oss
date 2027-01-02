import { describe, expect, it } from 'vitest';
import { nodeSqliteClient } from '../../repository/sqlite/NodeSqliteClient';
import { createFixtureApp, ORG_PRODUCTION, SIGN_IN_EMAIL, signIn, TENANT_SAMPLE_KOBO } from '../rest/testing/AppFixture';
import { phoneHandoffNotifier } from './phoneHandoffNotifier';

const runtime = {
  nowIso: () => '2026-12-30T00:00:00.000Z',
  newId: () => 'mail-1',
  newSecret: () => 'secret',
  hashSecret: async (value: string) => value,
};

describe('phoneHandoffNotifier notification destination exclusion', () => {
  it('does not duplicate a handoff mail for an active email notification destination', async () => {
    const { app, db } = await createFixtureApp({ phoneReceptionState: 'released', notificationWebhookKey: 'fictional-webhook-key-12345678901234567890' });
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const createResponse = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/notification-destinations`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'email', name: 'Owner destination', emailAddress: 'staff@example.com' }),
    });
    expect(createResponse.status).toBe(201);
    db.prepare('INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance) VALUES (?, ?, ?, ?, ?)').run('phone-line', TENANT_SAMPLE_KOBO, '09000000000', '{}', '案内');
    db.prepare('INSERT INTO inquiries (id, tenant_id, organization_id, channel, phone_line_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run('inquiry-phone', TENANT_SAMPLE_KOBO, ORG_PRODUCTION, 'phone', 'phone-line', 'handoff', '2026-12-30T00:00:00.000Z');
    db.prepare('INSERT INTO inquiry_handoffs (id, inquiry_id, reason, status) VALUES (?, ?, ?, ?)').run('handoff-phone', 'inquiry-phone', 'ungrounded_answer', 'waiting');
    const notifier = phoneHandoffNotifier({ sql: nodeSqliteClient(db), runtime, publicBaseUrl: 'https://reply.example.test' });
    await notifier.notify({ tenantId: TENANT_SAMPLE_KOBO, inquiryId: 'inquiry-phone', skipNotificationDestinationEmails: true });
    expect(db.prepare('SELECT to_address FROM mail_outbox').all()).toEqual([]);
  });
});
