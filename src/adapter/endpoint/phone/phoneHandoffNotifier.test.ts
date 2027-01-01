import { describe, expect, it } from 'vitest';
import { nodeSqliteClient } from '../../repository/sqlite/NodeSqliteClient';
import { createFixtureDatabase, ORG_PRODUCTION, TENANT_SAMPLE_KOBO } from '../rest/testing/AppFixture';
import { phoneHandoffNotifier } from './phoneHandoffNotifier';

const runtime = {
  nowIso: () => '2026-12-30T00:00:00.000Z',
  newId: (() => {
    let sequence = 0;
    return () => `mail-${++sequence}`;
  })(),
  newSecret: () => 'unused',
  hashSecret: async (secret: string) => secret,
};

describe('phoneHandoffNotifier', () => {
  it('stores a staff handoff mail in the outbox with the public inquiry link', async () => {
    const { db } = await createFixtureDatabase();
    db.prepare(
      'INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance) VALUES (?, ?, ?, ?, ?)',
    ).run('phone-line', TENANT_SAMPLE_KOBO, '09000000000', '{}', '案内');
    db.prepare(
      "INSERT INTO inquiries (id, tenant_id, organization_id, channel, phone_line_id, status, created_at) VALUES (?, ?, ?, 'phone', ?, 'handoff', ?)",
    ).run('inquiry-phone', TENANT_SAMPLE_KOBO, ORG_PRODUCTION, 'phone-line', '2026-12-30T00:00:00.000Z');
    db.prepare("UPDATE users SET status = 'suspended' WHERE id = 'user-owner'").run();
    db.prepare('INSERT INTO inquiry_handoffs (id, inquiry_id, reason, status) VALUES (?, ?, ?, ?)').run(
      'handoff-phone',
      'inquiry-phone',
      'ungrounded_answer',
      'waiting',
    );
    const notifier = phoneHandoffNotifier({
      sql: nodeSqliteClient(db),
      runtime,
      publicBaseUrl: 'https://reply.example.test',
    });

    await notifier.notify({ tenantId: TENANT_SAMPLE_KOBO, inquiryId: 'inquiry-phone' });

    expect(db.prepare('SELECT to_address, body, kind FROM mail_outbox').all()).toEqual([
      {
        to_address: 'staff@example.com',
        body: 'ungrounded_answer\nhttps://reply.example.test/inquiries/inquiry-phone',
        kind: 'staffHandoffNotice',
      },
    ]);
  });
});
