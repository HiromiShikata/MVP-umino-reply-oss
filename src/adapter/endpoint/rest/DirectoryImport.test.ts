import { describe, expect, it } from 'vitest';
import {
  createFixtureApp,
  PERMISSION_LIST,
  signIn,
  TENANT_OTHER,
  TENANT_SAMPLE_KOBO,
  USER_STAFF,
} from './testing/AppFixture';

const csv = (rows: string[]) => ['name,email,role,organizations', ...rows].join('\n');
const postCsv = (app: Parameters<typeof signIn>[0], path: string, csvText: string, cookie: string) =>
  app.request(path, {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ csvText }),
  });

const validRow = '新メンバー,new.member@example.com,担当者,制作部;開発';

describe('directory import validation', () => {
  it('rejects a header other than the exact contract header', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, 'owner@example.com');
    const response = await postCsv(
      app,
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/users/validate`,
      'name,mail,role,organizations\n',
      cookie,
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      status: 'validated',
      rowCount: 0,
      errorCount: 1,
      rows: [{ result: 'invalid', errors: ['見出し不正'] }],
    });
  });

  it.each([
    ['empty email', '新メンバー,,担当者,', 'メールアドレスなし'],
    ['malformed email', '新メンバー,not-email,担当者,', 'メールアドレス不正'],
    ['unknown role', '新メンバー,new@example.com,Unknown,', 'ロールなし'],
    ['unknown organization', '新メンバー,new@example.com,担当者,存在しない部', '組織なし'],
  ])('marks %s invalid with its short reason', async (_name, row, reason) => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, 'owner@example.com');
    const response = await postCsv(
      app,
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/users/validate`,
      csv([row]),
      cookie,
    );
    const body = (await response.json()) as { rows: { lineNumber: number; result: string; errors: string[] }[] };
    const firstRow = body.rows[0];
    expect(firstRow).toBeDefined();
    if (firstRow === undefined) throw new Error('validation response has no rows');
    expect(firstRow).toMatchObject({
      lineNumber: 2,
      result: 'invalid',
      errors: [reason],
    });
  });

  it('resolves semicolon organizations and accepts an empty organization cell', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, 'owner@example.com');
    const response = await postCsv(
      app,
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/users/validate`,
      csv(['No org,no-org@example.com,担当者,', validRow]),
      cookie,
    );
    const body = (await response.json()) as { rows: { organizationNames: string[]; result: string }[] };
    expect(body.rows).toEqual(
      expect.arrayContaining([
        {
          organizationNames: [],
          result: 'valid',
          lineNumber: 2,
          email: 'no-org@example.com',
          displayName: 'No org',
          roleName: '担当者',
          errors: [],
        },
        expect.objectContaining({ organizationNames: ['制作部', '開発'], result: 'valid' }),
      ]),
    );
  });

  it.each([['duplicate email', csv([validRow, validRow]), 2, 'invalid', 'メールアドレス重複']])(
    'rejects %s',
    async (_name, csvText, rowCount, result, reason) => {
      const { app } = await createFixtureApp();
      const cookie = await signIn(app, 'owner@example.com');
      const body = (await (
        await postCsv(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/users/validate`, csvText, cookie)
      ).json()) as { rows: { result: string }[] };
      expect(body.rows).toHaveLength(rowCount);
      expect(body.rows.at(-1)).toMatchObject({ result, errors: [reason] });
    },
  );

  it('marks an existing user as registered without counting an error', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, 'owner@example.com');
    const body = (await (
      await postCsv(
        app,
        `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/users/validate`,
        csv(['Owner,owner@example.com,担当者,']),
        cookie,
      )
    ).json()) as { errorCount: number; rows: { result: string; errors: string[] }[] };
    expect(body).toMatchObject({ errorCount: 0, rows: [{ result: 'registered', errors: [] }] });
  });

  it('validates without creating users, invitations, or mail, but records the import', async () => {
    const { app, db, mail } = await createFixtureApp();
    const cookie = await signIn(app, 'owner@example.com');
    const response = await postCsv(
      app,
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/users/validate`,
      csv([validRow]),
      cookie,
    );
    expect(response.status).toBe(200);
    expect(
      db.prepare('SELECT COUNT(*) AS count FROM users WHERE email = ?').get('new.member@example.com'),
    ).toMatchObject({ count: 0 });
    expect(db.prepare('SELECT COUNT(*) AS count FROM invitations').get()).toMatchObject({ count: 0 });
    expect(mail.sent).toHaveLength(0);
    expect(db.prepare('SELECT status FROM directory_imports').get()).toMatchObject({ status: 'validated' });
  });
});

describe('directory import apply', () => {
  it('rejects every row and creates no invitation when any row is wrong', async () => {
    const { app, db, mail } = await createFixtureApp();
    const cookie = await signIn(app, 'owner@example.com');
    const body = (await (
      await postCsv(
        app,
        `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/users/apply`,
        csv([validRow, 'Bad,bad-email,担当者,']),
        cookie,
      )
    ).json()) as { status: string; errorCount: number; rows: { result: string }[] };
    expect(body).toMatchObject({ status: 'rejected', errorCount: 1 });
    expect(body.rows.map((row) => row.result)).toEqual(['valid', 'invalid']);
    expect(
      db.prepare('SELECT COUNT(*) AS count FROM invitations WHERE email = ?').get('new.member@example.com'),
    ).toMatchObject({ count: 0 });
    expect(mail.sent).toHaveLength(0);
    expect(db.prepare('SELECT status FROM directory_imports').get()).toMatchObject({ status: 'rejected' });
  });

  it('invites only valid rows when every row is valid', async () => {
    const { app, db, mail } = await createFixtureApp();
    const cookie = await signIn(app, 'owner@example.com');
    const body = (await (
      await postCsv(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/users/apply`, csv([validRow]), cookie)
    ).json()) as { status: string; rows: { result: string }[] };
    expect(body).toMatchObject({ status: 'applied', rows: [{ result: 'invited' }] });
    expect(
      db.prepare('SELECT COUNT(*) AS count FROM invitations WHERE email = ?').get('new.member@example.com'),
    ).toMatchObject({ count: 1 });
    expect(mail.sent).toHaveLength(1);
  });

  it('keeps successful invitations and marks only the failed mail invalid', async () => {
    const { app, db, mail } = await createFixtureApp();
    const originalPush = mail.sent.push.bind(mail.sent);
    let sendCount = 0;
    mail.sent.push = ((message) => {
      sendCount += 1;
      if (sendCount === 2) throw new Error('mail failed');
      return originalPush(message);
    }) as typeof mail.sent.push;
    const cookie = await signIn(app, 'owner@example.com');
    const body = (await (
      await postCsv(
        app,
        `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/users/apply`,
        csv([
          'First,first@example.com,担当者,',
          'Second,second@example.com,担当者,',
          'Third,third@example.com,担当者,',
        ]),
        cookie,
      )
    ).json()) as { status: string; rows: { result: string; errors: string[] }[] };
    expect(body).toMatchObject({
      status: 'applied',
      rows: [
        { result: 'invited' },
        { result: 'invalid', errors: ['招待メールを送れませんでした'] },
        { result: 'invited' },
      ],
    });
    expect(db.prepare('SELECT COUNT(*) AS count FROM invitations').get()).toMatchObject({ count: 2 });
    expect(mail.sent).toHaveLength(2);
    for (const sent of mail.sent) {
      expect(db.prepare('SELECT COUNT(*) AS count FROM invitations WHERE email = ?').get(sent.to)).toMatchObject({
        count: 1,
      });
      expect(sent.body).toContain('https://reply.example.test/invitations/');
    }
  });

  it('rejects the apply when every invitation mail fails and creates no invitation', async () => {
    const { app, db } = await createFixtureApp({ mailFailure: true });
    const cookie = await signIn(app, 'owner@example.com');
    const body = (await (
      await postCsv(
        app,
        `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/users/apply`,
        csv(['First,first@example.com,担当者,', 'Second,second@example.com,担当者,']),
        cookie,
      )
    ).json()) as { status: string };
    expect(body.status).toBe('rejected');
    expect(db.prepare('SELECT COUNT(*) AS count FROM invitations').get()).toMatchObject({ count: 0 });
  });

  it('allows an owner to import an owner role', async () => {
    const { app, db, mail } = await createFixtureApp();
    const cookie = await signIn(app, 'owner@example.com');
    const body = (await (
      await postCsv(
        app,
        `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/users/apply`,
        csv(['Owner,owner-new@example.com,Owner,']),
        cookie,
      )
    ).json()) as { status: string; rows: { result: string }[] };

    expect(body).toMatchObject({ status: 'applied', rows: [{ result: 'invited' }] });
    expect(
      db.prepare('SELECT COUNT(*) AS count FROM invitations WHERE email = ?').get('owner-new@example.com'),
    ).toMatchObject({ count: 1 });
    expect(mail.sent).toHaveLength(1);
  });

  it('refuses apply for staff', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, 'staff@example.com');
    expect(
      (
        await postCsv(
          app,
          `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/users/apply`,
          csv([validRow]),
          cookie,
        )
      ).status,
    ).toBe(403);
  });

  it('rejects a role the actor cannot grant without inviting it', async () => {
    const { app, db, mail } = await createFixtureApp();
    db.prepare("INSERT INTO roles (id, tenant_id, kind, name) VALUES (?, ?, 'custom', ?)").run(
      'role-manager',
      TENANT_SAMPLE_KOBO,
      '管理',
    );
    for (const permission of PERMISSION_LIST) {
      db.prepare('INSERT INTO role_permissions (role_id, permission) VALUES (?, ?)').run('role-manager', permission);
    }
    db.prepare(
      "INSERT INTO users (id, tenant_id, role_id, email, display_name, password_hash, status) SELECT ?, tenant_id, ?, ?, ?, password_hash, 'active' FROM users WHERE id = ?",
    ).run('user-manager', 'role-manager', 'manager@example.com', '管理', USER_STAFF);
    const cookie = await signIn(app, 'manager@example.com');
    const body = (await (
      await postCsv(
        app,
        `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/users/apply`,
        csv(['Owner,owner-new@example.com,Owner,']),
        cookie,
      )
    ).json()) as { rows: { result: string; errors: string[] }[] };
    const firstRow = body.rows[0];
    expect(firstRow).toBeDefined();
    if (firstRow === undefined) throw new Error('apply response has no rows');
    expect(firstRow).toMatchObject({ result: 'invalid', errors: ['権限外のロール'] });
    expect(
      db.prepare('SELECT COUNT(*) AS count FROM invitations WHERE email = ?').get('owner-new@example.com'),
    ).toMatchObject({ count: 0 });
    expect(mail.sent).toHaveLength(0);
  });

  it('rejects a role holding a permission the role manager lacks without inviting it', async () => {
    const { app, db, mail } = await createFixtureApp();
    const [held, lacked] = ['UserOrganizationManagement', 'RoleManagement'];
    const insertRole = db.prepare("INSERT INTO roles (id, tenant_id, kind, name) VALUES (?, ?, 'custom', ?)");
    insertRole.run('role-manager', TENANT_SAMPLE_KOBO, '管理');
    insertRole.run('role-wider', TENANT_SAMPLE_KOBO, 'ロール管理');
    const insertPermission = db.prepare('INSERT INTO role_permissions (role_id, permission) VALUES (?, ?)');
    insertPermission.run('role-manager', held);
    insertPermission.run('role-wider', lacked);
    db.prepare(
      "INSERT INTO users (id, tenant_id, role_id, email, display_name, password_hash, status) SELECT ?, tenant_id, ?, ?, ?, password_hash, 'active' FROM users WHERE id = ?",
    ).run('user-manager', 'role-manager', 'manager@example.com', '管理', USER_STAFF);
    const cookie = await signIn(app, 'manager@example.com');
    const body = (await (
      await postCsv(
        app,
        `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/users/apply`,
        csv(['Wider,wider-new@example.com,ロール管理,']),
        cookie,
      )
    ).json()) as { rows: { result: string; errors: string[] }[] };

    expect(body.rows).toMatchObject([{ result: 'invalid', errors: ['権限外のロール'] }]);
    expect(
      db.prepare('SELECT COUNT(*) AS count FROM invitations WHERE email = ?').get('wider-new@example.com'),
    ).toMatchObject({ count: 0 });
    expect(mail.sent).toHaveLength(0);
  });

  it("lists only the signed-in tenant's imports newest first", async () => {
    let currentNowIso = '2026-12-28T00:00:00.000Z';
    const fixtureOptions = {
      get nowIso() {
        return currentNowIso;
      },
    };
    const { app } = await createFixtureApp(fixtureOptions);
    const cookie = await signIn(app, 'owner@example.com');
    await postCsv(
      app,
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/users/validate`,
      csv([validRow]),
      cookie,
    );
    currentNowIso = '2026-12-28T00:00:01.000Z';
    await postCsv(
      app,
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports/users/validate`,
      csv(['Another,another@example.com,担当者,']),
      cookie,
    );
    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/directory-imports`, {
      headers: { cookie },
    });
    const body = (await response.json()) as {
      imports: { status: string; rowCount: number; errorCount: number; createdAt: string }[];
    };
    expect(response.status).toBe(200);
    expect(body.imports).toHaveLength(2);
    const newestImport = body.imports[0];
    const oldestImport = body.imports[1];
    expect(newestImport).toBeDefined();
    expect(oldestImport).toBeDefined();
    if (newestImport === undefined || oldestImport === undefined)
      throw new Error('import list has fewer than two items');
    expect(newestImport.createdAt >= oldestImport.createdAt).toBe(true);
    expect(
      body.imports.every((item) => item.status === 'validated' && item.rowCount === 1 && item.errorCount === 0),
    ).toBe(true);
  });

  it('isolates directory import endpoints by tenant', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, 'owner@example.com');
    expect(
      (await postCsv(app, `/api/v1/tenants/${TENANT_OTHER}/directory-imports/users/validate`, csv([validRow]), cookie))
        .status,
    ).toBe(404);
    expect(
      (await app.request(`/api/v1/tenants/${TENANT_OTHER}/directory-imports`, { headers: { cookie } })).status,
    ).toBe(404);
  });
});
