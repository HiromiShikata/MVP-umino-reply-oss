import { describe, expect, it } from 'vitest';
import {
  createFixtureApp,
  FIXTURE_PASSWORD,
  ORG_DEVELOPMENT,
  ORG_PRODUCTION,
  ORG_SALES,
  SIGN_IN_EMAIL,
  signIn,
  TENANT_OTHER,
  TENANT_SAMPLE_KOBO,
  USER_OTHER_OWNER,
  USER_OWNER,
  USER_STAFF,
} from './testing/AppFixture';

type Fixture = Awaited<ReturnType<typeof createFixtureApp>>;
type FixtureDatabase = Fixture['db'];
type FixtureApp = Fixture['app'];

type CandidatesResponse = { candidates: { userId: string; displayName: string }[] };
type ErrorResponse = { error: { code: string } };
type DetailResponse = { inquiry: { id: string } };

const INQUIRY_IN_PRODUCTION = 'inquiry-in-production';
const INQUIRY_OUT_OF_STAFF_VIEW = 'inquiry-out-of-staff-view';
const INQUIRY_IN_DEVELOPMENT = 'inquiry-in-development';
const USER_VIEWS_PARENT_ORGANIZATION = 'user-views-parent-organization';
const USER_VIEWS_CHILD_ORGANIZATION = 'user-views-child-organization';
const ROLE_KNOWLEDGE_ONLY = 'role-knowledge-only';
const ROLE_OTHER_TENANT_STAFF = 'role-other-tenant-staff';
const USER_NO_VIEWABLE_ORGANIZATION = 'user-no-viewable-organization';
const USER_WITHOUT_INQUIRY_PERMISSION = 'user-without-inquiry-permission';
const USER_SUSPENDED = 'user-suspended';
const USER_OTHER_TENANT_STAFF = 'user-other-tenant-staff';
const USER_SORT_BRAVO = 'user-sort-bravo';
const USER_SORT_ALPHA = 'user-sort-alpha';
const USER_SAME_NAME_2 = 'user-same-name-2';
const USER_SAME_NAME_1 = 'user-same-name-1';

const candidatesPath = (inquiryId: string) =>
  `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/${inquiryId}/assignee-candidates`;
const assigneePath = (inquiryId: string) => `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/${inquiryId}/assignee`;
const detailPath = (inquiryId: string) => `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/${inquiryId}`;

const request = async (
  app: FixtureApp,
  path: string,
  method = 'GET',
  cookie?: string,
  body?: unknown,
): Promise<Response> =>
  await app.request(path, {
    method,
    headers: { ...(cookie ? { cookie } : {}), 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const readJson = async <T>(response: Response): Promise<T> => (await response.json()) as T;

const candidateUserIds = async (app: FixtureApp, cookie: string, inquiryId: string): Promise<string[]> => {
  const response = await request(app, candidatesPath(inquiryId), 'GET', cookie);
  expect(response.status).toBe(200);
  return (await readJson<CandidatesResponse>(response)).candidates.map((candidate) => candidate.userId);
};

const insertUser = (
  db: FixtureDatabase,
  input: {
    id: string;
    tenantId: string;
    roleId: string;
    displayName: string;
    status: 'active' | 'suspended';
    passwordHash: string;
  },
) =>
  db
    .prepare(
      'INSERT INTO users (id, tenant_id, role_id, email, display_name, password_hash, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
    .run(
      input.id,
      input.tenantId,
      input.roleId,
      `${input.id}@example.test`,
      input.displayName,
      input.passwordHash,
      input.status,
    );

const grantViewable = (db: FixtureDatabase, userId: string, organizationId: string) =>
  db
    .prepare('INSERT INTO user_viewable_organizations (user_id, organization_id) VALUES (?, ?)')
    .run(userId, organizationId);

const insertInquiryInOrganization = (db: FixtureDatabase, id: string, organizationId: string) => {
  const endpointId = `${id}-widget`;
  db.prepare(
    "INSERT INTO web_widgets (id, tenant_id, site_code, allowed_origins_json, accepting_state) VALUES (?, ?, ?, ?, 'accepting')",
  ).run(endpointId, TENANT_SAMPLE_KOBO, `${id}.test`, '[]');
  db.prepare(
    "INSERT INTO inquiries (id, tenant_id, organization_id, channel, web_widget_id, phone_line_id, status, created_at) VALUES (?, ?, ?, 'web', ?, NULL, 'open', ?)",
  ).run(id, TENANT_SAMPLE_KOBO, organizationId, endpointId, '2026-12-28T00:00:00.000Z');
};

const storedAssigneeUserId = (db: FixtureDatabase, inquiryId: string): string | null => {
  const row = db.prepare('SELECT assignee_user_id AS assigneeUserId FROM inquiries WHERE id = ?').get(inquiryId) as
    | { assigneeUserId: string | null }
    | undefined;
  if (row === undefined) throw new Error(`inquiry ${inquiryId} not found`);
  return row.assigneeUserId;
};

const setupFixture = async (): Promise<{ app: FixtureApp; db: FixtureDatabase; ownerCookie: string }> => {
  const { app, db } = await createFixtureApp();
  const passwordHash = (
    db.prepare('SELECT password_hash AS hash FROM users WHERE id = ?').get(USER_STAFF) as {
      hash: string;
    }
  ).hash;

  db.prepare("INSERT INTO roles (id, tenant_id, kind, name) VALUES (?, ?, 'custom', ?)").run(
    ROLE_KNOWLEDGE_ONLY,
    TENANT_SAMPLE_KOBO,
    '回答情報の担当',
  );
  db.prepare("INSERT INTO role_permissions (role_id, permission) VALUES (?, 'KnowledgeManagement')").run(
    ROLE_KNOWLEDGE_ONLY,
  );
  db.prepare("INSERT INTO roles (id, tenant_id, kind, name) VALUES (?, ?, 'custom', ?)").run(
    ROLE_OTHER_TENANT_STAFF,
    TENANT_OTHER,
    '担当者',
  );
  db.prepare("INSERT INTO role_permissions (role_id, permission) VALUES (?, 'InquiryHandling')").run(
    ROLE_OTHER_TENANT_STAFF,
  );

  insertUser(db, {
    id: USER_NO_VIEWABLE_ORGANIZATION,
    tenantId: TENANT_SAMPLE_KOBO,
    roleId: 'role-staff',
    displayName: '閲覧組織なし',
    status: 'active',
    passwordHash,
  });
  insertUser(db, {
    id: USER_WITHOUT_INQUIRY_PERMISSION,
    tenantId: TENANT_SAMPLE_KOBO,
    roleId: ROLE_KNOWLEDGE_ONLY,
    displayName: '権限なし',
    status: 'active',
    passwordHash,
  });
  grantViewable(db, USER_WITHOUT_INQUIRY_PERMISSION, ORG_PRODUCTION);
  insertUser(db, {
    id: USER_SUSPENDED,
    tenantId: TENANT_SAMPLE_KOBO,
    roleId: 'role-staff',
    displayName: '停止中',
    status: 'suspended',
    passwordHash,
  });
  grantViewable(db, USER_SUSPENDED, ORG_PRODUCTION);
  insertUser(db, {
    id: USER_OTHER_TENANT_STAFF,
    tenantId: TENANT_OTHER,
    roleId: ROLE_OTHER_TENANT_STAFF,
    displayName: '別テナントの担当者',
    status: 'active',
    passwordHash,
  });
  grantViewable(db, USER_OTHER_TENANT_STAFF, ORG_PRODUCTION);
  for (const [id, displayName] of [
    [USER_SORT_BRAVO, 'Bravo'],
    [USER_SORT_ALPHA, 'Alpha'],
    [USER_SAME_NAME_2, 'Same'],
    [USER_SAME_NAME_1, 'Same'],
  ] as const) {
    insertUser(db, {
      id,
      tenantId: TENANT_SAMPLE_KOBO,
      roleId: 'role-staff',
      displayName,
      status: 'active',
      passwordHash,
    });
    grantViewable(db, id, ORG_PRODUCTION);
  }

  insertInquiryInOrganization(db, INQUIRY_IN_PRODUCTION, ORG_PRODUCTION);
  insertInquiryInOrganization(db, INQUIRY_OUT_OF_STAFF_VIEW, ORG_SALES);
  insertInquiryInOrganization(db, INQUIRY_IN_DEVELOPMENT, ORG_DEVELOPMENT);

  insertUser(db, {
    id: USER_VIEWS_PARENT_ORGANIZATION,
    tenantId: TENANT_SAMPLE_KOBO,
    roleId: 'role-staff',
    displayName: '親組織を閲覧',
    status: 'active',
    passwordHash,
  });
  grantViewable(db, USER_VIEWS_PARENT_ORGANIZATION, ORG_PRODUCTION);
  insertUser(db, {
    id: USER_VIEWS_CHILD_ORGANIZATION,
    tenantId: TENANT_SAMPLE_KOBO,
    roleId: 'role-staff',
    displayName: '子組織を閲覧',
    status: 'active',
    passwordHash,
  });
  grantViewable(db, USER_VIEWS_CHILD_ORGANIZATION, ORG_DEVELOPMENT);

  const ownerCookie = await signIn(app, SIGN_IN_EMAIL.owner);
  return { app, db, ownerCookie };
};

describe('inquiry assignee candidates HTTP acceptance', () => {
  it('includes the tenant owner even though the owner has no viewable organization row', async () => {
    const { app, ownerCookie } = await setupFixture();
    expect(await candidateUserIds(app, ownerCookie, INQUIRY_IN_PRODUCTION)).toContain(USER_OWNER);
  });

  it("includes a staff member with InquiryHandling who can view the inquiry's organization", async () => {
    const { app, ownerCookie } = await setupFixture();
    expect(await candidateUserIds(app, ownerCookie, INQUIRY_IN_PRODUCTION)).toContain(USER_STAFF);
  });

  it("excludes a staff member with InquiryHandling who cannot view the inquiry's organization", async () => {
    const { app, ownerCookie } = await setupFixture();
    expect(await candidateUserIds(app, ownerCookie, INQUIRY_IN_PRODUCTION)).not.toContain(
      USER_NO_VIEWABLE_ORGANIZATION,
    );
  });

  it('excludes a member who can view the organization but whose role lacks InquiryHandling', async () => {
    const { app, ownerCookie } = await setupFixture();
    expect(await candidateUserIds(app, ownerCookie, INQUIRY_IN_PRODUCTION)).not.toContain(
      USER_WITHOUT_INQUIRY_PERMISSION,
    );
  });

  it("includes a staff member whose viewable organization is the parent of the inquiry's organization", async () => {
    const { app, ownerCookie } = await setupFixture();
    expect(await candidateUserIds(app, ownerCookie, INQUIRY_IN_DEVELOPMENT)).toContain(USER_VIEWS_PARENT_ORGANIZATION);
  });

  it("excludes a staff member whose viewable organization is a child of the inquiry's organization", async () => {
    const { app, ownerCookie } = await setupFixture();
    expect(await candidateUserIds(app, ownerCookie, INQUIRY_IN_PRODUCTION)).not.toContain(
      USER_VIEWS_CHILD_ORGANIZATION,
    );
  });

  it('accepts a parent-viewable candidate with 204', async () => {
    const { app, db, ownerCookie } = await setupFixture();
    const response = await request(app, assigneePath(INQUIRY_IN_DEVELOPMENT), 'PUT', ownerCookie, {
      assigneeUserId: USER_VIEWS_PARENT_ORGANIZATION,
    });
    expect(response.status).toBe(204);
    expect(storedAssigneeUserId(db, INQUIRY_IN_DEVELOPMENT)).toBe(USER_VIEWS_PARENT_ORGANIZATION);
  });

  it('excludes a suspended user', async () => {
    const { app, ownerCookie } = await setupFixture();
    expect(await candidateUserIds(app, ownerCookie, INQUIRY_IN_PRODUCTION)).not.toContain(USER_SUSPENDED);
  });

  it("excludes users of another tenant, including the other tenant's owner", async () => {
    const { app, ownerCookie } = await setupFixture();
    const ids = await candidateUserIds(app, ownerCookie, INQUIRY_IN_PRODUCTION);
    expect(ids).not.toContain(USER_OTHER_TENANT_STAFF);
    expect(ids).not.toContain(USER_OTHER_OWNER);
  });

  it('lists candidates sorted by displayName and then by userId', async () => {
    const { app, ownerCookie } = await setupFixture();
    const ids = await candidateUserIds(app, ownerCookie, INQUIRY_IN_PRODUCTION);
    const ordered = ids.filter((id) =>
      [USER_SORT_BRAVO, USER_SORT_ALPHA, USER_SAME_NAME_1, USER_SAME_NAME_2].includes(id),
    );
    expect(ordered).toEqual([USER_SORT_ALPHA, USER_SORT_BRAVO, USER_SAME_NAME_1, USER_SAME_NAME_2]);
  });

  it('returns 401 without a session', async () => {
    const { app } = await setupFixture();
    expect((await request(app, candidatesPath(INQUIRY_IN_PRODUCTION))).status).toBe(401);
  });

  it('returns 403 for a signed-in user whose role lacks InquiryHandling', async () => {
    const { app } = await setupFixture();
    const cookie = await signIn(app, 'user-without-inquiry-permission@example.test', FIXTURE_PASSWORD);
    expect((await request(app, candidatesPath(INQUIRY_IN_PRODUCTION), 'GET', cookie)).status).toBe(403);
  });

  it("returns 404 for an inquiry outside the caller's view", async () => {
    const { app } = await setupFixture();
    const staffCookie = await signIn(app, SIGN_IN_EMAIL.staff);
    expect((await request(app, candidatesPath(INQUIRY_IN_PRODUCTION), 'GET', staffCookie)).status).toBe(200);
    expect((await request(app, candidatesPath(INQUIRY_OUT_OF_STAFF_VIEW), 'GET', staffCookie)).status).toBe(404);
  });

  it('accepts a candidate with 204 and the next detail read shows that assignee', async () => {
    const { app, db, ownerCookie } = await setupFixture();
    const response = await request(app, assigneePath(INQUIRY_IN_PRODUCTION), 'PUT', ownerCookie, {
      assigneeUserId: USER_STAFF,
    });
    expect(response.status).toBe(204);
    expect(storedAssigneeUserId(db, INQUIRY_IN_PRODUCTION)).toBe(USER_STAFF);
    const detail = await request(app, detailPath(INQUIRY_IN_PRODUCTION), 'GET', ownerCookie);
    expect(detail.status).toBe(200);
    expect(JSON.stringify(await readJson<DetailResponse>(detail))).toContain(USER_STAFF);
  });

  it('refuses a same-tenant non-candidate with 400 invalid_input and keeps the assignee unchanged', async () => {
    const { app, db, ownerCookie } = await setupFixture();
    db.prepare('UPDATE inquiries SET assignee_user_id = ? WHERE id = ?').run(USER_OWNER, INQUIRY_IN_PRODUCTION);
    const response = await request(app, assigneePath(INQUIRY_IN_PRODUCTION), 'PUT', ownerCookie, {
      assigneeUserId: USER_NO_VIEWABLE_ORGANIZATION,
    });
    expect(response.status).toBe(400);
    expect((await readJson<ErrorResponse>(response)).error.code).toBe('invalid_input');
    expect(storedAssigneeUserId(db, INQUIRY_IN_PRODUCTION)).toBe(USER_OWNER);
  });

  it('refuses a user of another tenant with 400 invalid_input and keeps the assignee unchanged', async () => {
    const { app, db, ownerCookie } = await setupFixture();
    db.prepare('UPDATE inquiries SET assignee_user_id = ? WHERE id = ?').run(USER_OWNER, INQUIRY_IN_PRODUCTION);
    const response = await request(app, assigneePath(INQUIRY_IN_PRODUCTION), 'PUT', ownerCookie, {
      assigneeUserId: USER_OTHER_TENANT_STAFF,
    });
    expect(response.status).toBe(400);
    expect((await readJson<ErrorResponse>(response)).error.code).toBe('invalid_input');
    expect(storedAssigneeUserId(db, INQUIRY_IN_PRODUCTION)).toBe(USER_OWNER);
  });

  it('accepts null with 204 and clears the assignee', async () => {
    const { app, db, ownerCookie } = await setupFixture();
    db.prepare('UPDATE inquiries SET assignee_user_id = ? WHERE id = ?').run(USER_STAFF, INQUIRY_IN_PRODUCTION);
    const response = await request(app, assigneePath(INQUIRY_IN_PRODUCTION), 'PUT', ownerCookie, {
      assigneeUserId: null,
    });
    expect(response.status).toBe(204);
    expect(storedAssigneeUserId(db, INQUIRY_IN_PRODUCTION)).toBeNull();
  });
});
