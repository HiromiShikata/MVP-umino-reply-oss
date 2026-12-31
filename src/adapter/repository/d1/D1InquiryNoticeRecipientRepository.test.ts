import { describe, expect, it } from 'vitest';
import { inquiryHandoffStaffNotify } from '../../../domain/usecase/inquiry/InquiryHandoffStaffNotify';
import {
  createFixtureDatabase,
  ORG_DEVELOPMENT,
  ORG_SALES,
  TENANT_OTHER,
  TENANT_SAMPLE_KOBO,
} from '../../endpoint/rest/testing/AppFixture';
import { d1OutboxMailPort } from '../../mail/D1OutboxMailPort';
import { nodeSqliteClient } from '../sqlite/NodeSqliteClient';
import { d1InquiryNoticeRecipientRepository } from './D1InquiryNoticeRecipientRepository';

const seedInquiry = (inquiryId: string, tenantId: string, organizationId: string | null = null) =>
  `INSERT INTO web_widgets (id, tenant_id, site_code, allowed_origins_json, accepting_state) VALUES ('widget-${inquiryId}', '${tenantId}', 'site-${inquiryId}', '[]', 'accepting');
   INSERT INTO inquiries (id, tenant_id, channel, web_widget_id, status, created_at, organization_id) VALUES ('${inquiryId}', '${tenantId}', 'web', 'widget-${inquiryId}', 'open', '2026-12-29T00:00:00Z', ${organizationId === null ? 'NULL' : `'${organizationId}'`});`;

describe('d1InquiryNoticeRecipientRepository', () => {
  it('lists the owner and the staff who can view the inquiry organization, and no one else', async () => {
    const { db } = await createFixtureDatabase();
    db.exec(
      seedInquiry('inq-notice', TENANT_SAMPLE_KOBO, ORG_DEVELOPMENT) +
        seedInquiry('inq-sales', TENANT_SAMPLE_KOBO, ORG_SALES) +
        seedInquiry('inq-other', TENANT_OTHER),
    );
    const repository = d1InquiryNoticeRecipientRepository({ sql: nodeSqliteClient(db) });

    expect(await repository.listNoticeRecipients('inq-notice')).toEqual([
      { email: 'owner@example.com', displayName: 'オーナー' },
      { email: 'staff@example.com', displayName: '担当者' },
    ]);
    expect(await repository.listNoticeRecipients('inq-sales')).toEqual([
      { email: 'owner@example.com', displayName: 'オーナー' },
    ]);
    expect(await repository.listNoticeRecipients('inq-missing')).toEqual([]);
  });

  it('sends an inquiry without organization only to the owner', async () => {
    const { db } = await createFixtureDatabase();
    db.exec(seedInquiry('inq-no-org', TENANT_SAMPLE_KOBO));
    const repository = d1InquiryNoticeRecipientRepository({ sql: nodeSqliteClient(db) });

    expect(await repository.listNoticeRecipients('inq-no-org')).toEqual([
      { email: 'owner@example.com', displayName: 'オーナー' },
    ]);
  });

  it('excludes suspended users', async () => {
    const { db } = await createFixtureDatabase();
    db.exec(seedInquiry('inq-suspended', TENANT_SAMPLE_KOBO, ORG_DEVELOPMENT));
    db.exec("UPDATE users SET status = 'suspended' WHERE email = 'staff@example.com'");
    const repository = d1InquiryNoticeRecipientRepository({ sql: nodeSqliteClient(db) });

    expect(await repository.listNoticeRecipients('inq-suspended')).toEqual([
      { email: 'owner@example.com', displayName: 'オーナー' },
    ]);
  });

  it('writes one staff handoff notice per recipient to mail_outbox', async () => {
    const { db } = await createFixtureDatabase();
    db.exec(seedInquiry('inq-handoff', TENANT_SAMPLE_KOBO, ORG_DEVELOPMENT));
    const sql = nodeSqliteClient(db);
    const notify = inquiryHandoffStaffNotify({
      recipientRepository: d1InquiryNoticeRecipientRepository({ sql }),
      publicBaseUrl: 'https://reply.example.test',
      mailPort: d1OutboxMailPort({
        sql,
        runtime: {
          nowIso: () => '2026-12-29T00:00:00Z',
          newId: () => crypto.randomUUID(),
          newSecret: () => 'unused',
          hashSecret: async () => 'unused',
        },
      }),
    });

    const sent = await notify({ inquiryId: 'inq-handoff', handoffReason: '担当者が必要' });

    expect(sent).toBe(2);
    expect(db.prepare('SELECT kind, to_address FROM mail_outbox ORDER BY to_address').all()).toEqual([
      { kind: 'staffHandoffNotice', to_address: 'owner@example.com' },
      { kind: 'staffHandoffNotice', to_address: 'staff@example.com' },
    ]);
  });
});
