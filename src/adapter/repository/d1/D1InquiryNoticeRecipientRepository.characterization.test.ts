import { describe, expect, it } from 'vitest';
import { createFixtureDatabase, ORG_DEVELOPMENT, TENANT_SAMPLE_KOBO } from '../../endpoint/rest/testing/AppFixture';
import { nodeSqliteClient } from '../sqlite/NodeSqliteClient';
import { d1InquiryNoticeRecipientRepository } from './D1InquiryNoticeRecipientRepository';

describe('notice recipient ordering and descendant visibility', () => {
  it('includes active permitted users from an ancestor and orders recipients by email', async () => {
    const { db } = await createFixtureDatabase();
    db.exec(
      "INSERT INTO web_widgets (id, tenant_id, site_code, allowed_origins_json, accepting_state) VALUES ('notice-widget', 'tenant-sample-kobo', 'notice-site', '[]', 'accepting');" +
        "INSERT INTO inquiries (id, tenant_id, organization_id, channel, web_widget_id, status, created_at) VALUES ('notice-inquiry', 'tenant-sample-kobo', 'org-development', 'web', 'notice-widget', 'open', '2026-12-29T00:00:00Z');",
    );
    const passwordHash = (
      db.prepare('SELECT password_hash AS passwordHash FROM users LIMIT 1').get() as { passwordHash: string }
    ).passwordHash;
    for (const [id, email] of [
      ['notice-user-z', 'z@example.test'],
      ['notice-user-a', 'a@example.test'],
    ] as const) {
      db.prepare(
        "INSERT INTO users (id, tenant_id, role_id, email, display_name, password_hash, status) VALUES (?, ?, 'role-staff', ?, ?, ?, 'active')",
      ).run(id, TENANT_SAMPLE_KOBO, email, id, passwordHash);
      db.prepare('INSERT INTO user_viewable_organizations (user_id, organization_id) VALUES (?, ?)').run(
        id,
        ORG_DEVELOPMENT,
      );
    }
    const recipients = await d1InquiryNoticeRecipientRepository({ sql: nodeSqliteClient(db) }).listNoticeRecipients(
      'notice-inquiry',
    );
    const expectedEmails = (
      db.prepare("SELECT email FROM users WHERE tenant_id = ? AND status = 'active'").all(TENANT_SAMPLE_KOBO) as {
        email: string;
      }[]
    )
      .map((user) => user.email)
      .sort();
    expect(recipients.map((recipient) => recipient.email)).toEqual(expectedEmails);
  });
});
