import { describe, expect, it } from 'vitest';
import { createFixtureApp, ROLE_STAFF, signIn, TENANT_SAMPLE_KOBO } from './testing/AppFixture';

const csv = (row: string) => `name,email,role,organizations\n${row}`;
const apply = (app: Parameters<typeof signIn>[0], text: string, cookie: string) =>
  app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/users/apply`, {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ csvText: text }),
  });

describe('directory import role permissions', () => {
  it('rejects rows for permissions the importer does not have and registers nobody', async () => {
    const { app, db, mail } = await createFixtureApp();
    db.exec(
      `UPDATE role_permissions SET permission = 'UserOrganizationManagement' WHERE role_id = '${ROLE_STAFF}' AND permission = 'InquiryHandling'`,
    );
    db.exec(`INSERT INTO role_permissions (role_id, permission) VALUES ('${ROLE_STAFF}', 'RoleManagement')`);
    db.exec(
      "INSERT INTO roles (id, tenant_id, kind, name) VALUES ('role-knowledge', 'tenant-sample-kobo', 'custom', '知識担当')",
    );
    db.exec("INSERT INTO role_permissions (role_id, permission) VALUES ('role-knowledge', 'KnowledgeManagement')");
    const cookie = await signIn(app, 'staff@example.com');

    const response = await apply(app, csv('不足権限,missing.permission@example.com,知識担当,'), cookie);
    const body = (await response.json()) as { status: string; rows: { errors: string[] }[] };
    expect(body).toMatchObject({ status: 'rejected', rows: [{ errors: ['権限外のロール'] }] });
    expect(db.prepare('SELECT COUNT(*) AS count FROM invitations').get()).toMatchObject({ count: 0 });
    expect(mail.sent).toHaveLength(0);
  });

  it('rejects Owner for a non-Owner importer', async () => {
    const { app, db, mail } = await createFixtureApp();
    db.exec(
      `UPDATE role_permissions SET permission = 'UserOrganizationManagement' WHERE role_id = '${ROLE_STAFF}' AND permission = 'InquiryHandling'`,
    );
    db.exec(`INSERT INTO role_permissions (role_id, permission) VALUES ('${ROLE_STAFF}', 'RoleManagement')`);
    const cookie = await signIn(app, 'staff@example.com');

    const response = await apply(app, csv('Owner付与,owner.role@example.com,Owner,'), cookie);
    const body = (await response.json()) as { status: string; rows: { errors: string[] }[] };
    expect(body).toMatchObject({ status: 'rejected', rows: [{ errors: ['権限外のロール'] }] });
    expect(db.prepare('SELECT COUNT(*) AS count FROM invitations').get()).toMatchObject({ count: 0 });
    expect(mail.sent).toHaveLength(0);
  });

  it('allows an Owner to assign Owner and a role manager to assign a subset role', async () => {
    const ownerFixture = await createFixtureApp();
    const ownerCookie = await signIn(ownerFixture.app, 'owner@example.com');
    const ownerResponse = await apply(ownerFixture.app, csv('Owner付与,owner.role@example.com,Owner,'), ownerCookie);
    expect((await ownerResponse.json()) as { status: string }).toMatchObject({ status: 'applied' });
    expect(ownerFixture.db.prepare('SELECT COUNT(*) AS count FROM invitations').get()).toMatchObject({ count: 1 });

    const managerFixture = await createFixtureApp();
    managerFixture.db.exec(
      `UPDATE role_permissions SET permission = 'UserOrganizationManagement' WHERE role_id = '${ROLE_STAFF}' AND permission = 'InquiryHandling'`,
    );
    managerFixture.db.exec(
      `INSERT INTO role_permissions (role_id, permission) VALUES ('${ROLE_STAFF}', 'RoleManagement')`,
    );
    managerFixture.db.exec(
      "INSERT INTO roles (id, tenant_id, kind, name) VALUES ('role-subset', 'tenant-sample-kobo', 'custom', '組織担当')",
    );
    managerFixture.db.exec(
      "INSERT INTO role_permissions (role_id, permission) VALUES ('role-subset', 'UserOrganizationManagement')",
    );
    const managerCookie = await signIn(managerFixture.app, 'staff@example.com');
    const managerResponse = await apply(
      managerFixture.app,
      csv('組織担当付与,subset.role@example.com,組織担当,'),
      managerCookie,
    );
    expect((await managerResponse.json()) as { status: string }).toMatchObject({ status: 'applied' });
    expect(managerFixture.db.prepare('SELECT COUNT(*) AS count FROM invitations').get()).toMatchObject({ count: 1 });
  });
});
