import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { webCryptoPasswordHasher } from '../../../crypto/WebCryptoPasswordHasher';
import { webCryptoRuntime } from '../../../crypto/WebCryptoRuntime';
import { nodeSqliteClient } from '../../../repository/sqlite/NodeSqliteClient';
import { createApp } from '../createApp';
import { createInMemoryRecordingFileStore } from './InMemoryRecordingFileStore';

export const MIGRATIONS_PATH = resolve(process.cwd(), 'migrations');
export const FIXTURE_PASSWORD = 'correct-horse-battery';

export const TENANT_SAMPLE_KOBO = 'tenant-sample-kobo';
export const TENANT_OTHER = 'tenant-other';
export const ORG_HQ = 'org-hq';
export const ORG_SALES = 'org-sales';
export const ORG_PRODUCTION = 'org-production';
export const ORG_DEVELOPMENT = 'org-development';
export const ORG_OTHER_TENANT = 'org-other-tenant';
export const ROLE_STAFF = 'role-staff';
export const ROLE_OWNER_SAMPLE_KOBO = 'role-owner-sample-kobo';
export const USER_OWNER = 'user-owner';
export const USER_STAFF = 'user-staff';
export const USER_SUPER_ADMIN = 'user-super-admin';
export const USER_OTHER_OWNER = 'user-other-owner';

export const PERMISSION_LIST = [
  'InquiryHandling',
  'CallRecordManagement',
  'KnowledgeManagement',
  'UserOrganizationManagement',
  'RoleManagement',
  'ResponseSettings',
  'AuditLogViewing',
];

export const FIXTURE_HASH_ITERATIONS = 1;

export const fixtureSeedSql = (passwordHash: string): string => `
  INSERT INTO tenants (id, name, status, created_at) VALUES
    ('${TENANT_SAMPLE_KOBO}', '株式会社星砂ラボ', 'active', '2026-12-28T00:00:00.000Z'),
    ('${TENANT_OTHER}', '別テナント', 'active', '2026-12-28T00:00:00.000Z');
  INSERT INTO roles (id, tenant_id, kind, name) VALUES
    ('role-superadmin', NULL, 'superAdmin', 'SuperAdmin'),
    ('${ROLE_OWNER_SAMPLE_KOBO}', '${TENANT_SAMPLE_KOBO}', 'owner', 'Owner'),
    ('role-owner-other', '${TENANT_OTHER}', 'owner', 'Owner'),
    ('${ROLE_STAFF}', '${TENANT_SAMPLE_KOBO}', 'custom', '担当者');
  INSERT INTO role_permissions (role_id, permission) VALUES
    ${PERMISSION_LIST.map((permission) => `('${ROLE_OWNER_SAMPLE_KOBO}', '${permission}')`).join(',\n    ')};
  INSERT INTO role_permissions (role_id, permission) VALUES ('${ROLE_STAFF}', 'InquiryHandling');
  INSERT INTO organizations (id, tenant_id, parent_organization_id, name) VALUES
    ('${ORG_HQ}', '${TENANT_SAMPLE_KOBO}', NULL, '本社'),
    ('${ORG_SALES}', '${TENANT_SAMPLE_KOBO}', '${ORG_HQ}', '営業部'),
    ('${ORG_PRODUCTION}', '${TENANT_SAMPLE_KOBO}', '${ORG_HQ}', '制作部'),
    ('${ORG_DEVELOPMENT}', '${TENANT_SAMPLE_KOBO}', '${ORG_PRODUCTION}', '開発'),
    ('${ORG_OTHER_TENANT}', '${TENANT_OTHER}', NULL, '別テナントの本社');
  INSERT INTO users (id, tenant_id, role_id, email, display_name, password_hash, status) VALUES
    ('${USER_SUPER_ADMIN}', NULL, 'role-superadmin', 'superadmin@example.com', 'システム管理者', '${passwordHash}', 'active'),
    ('${USER_OWNER}', '${TENANT_SAMPLE_KOBO}', '${ROLE_OWNER_SAMPLE_KOBO}', 'owner@example.com', 'オーナー', '${passwordHash}', 'active'),
    ('${USER_STAFF}', '${TENANT_SAMPLE_KOBO}', '${ROLE_STAFF}', 'staff@example.com', '担当者', '${passwordHash}', 'active'),
    ('${USER_OTHER_OWNER}', '${TENANT_OTHER}', 'role-owner-other', 'owner@other-tenant.example', '別の Owner', '${passwordHash}', 'active');
  INSERT INTO user_viewable_organizations (user_id, organization_id) VALUES ('${USER_STAFF}', '${ORG_PRODUCTION}');
`;

export const createFixtureDatabase = async (): Promise<{ db: DatabaseSync; passwordHash: string }> => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  const migrationPaths = readdirSync(MIGRATIONS_PATH)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => resolve(MIGRATIONS_PATH, name));
  for (const migrationPath of migrationPaths) {
    db.exec(readFileSync(migrationPath, 'utf8'));
  }
  const hasher = webCryptoPasswordHasher(FIXTURE_HASH_ITERATIONS);
  const passwordHash = await hasher.hash(FIXTURE_PASSWORD);
  db.exec(fixtureSeedSql(passwordHash));
  return { db, passwordHash };
};

export const createFixtureApp = async (
  options: {
    readonly nowIso?: string;
    readonly googleClientId?: string;
    readonly googleIdTokenVerifier?: { verify(idToken: string): Promise<{ email: string } | null> };
    readonly mailFailure?: boolean;
    readonly publicBaseUrl?: string;
    readonly phoneReceptionState?: 'released' | 'unreleased';
    readonly notificationWebhookKey?: string;
    readonly notificationFetch?: typeof fetch;
  } = {},
) => {
  const { db } = await createFixtureDatabase();
  const sent: { to: string; subject: string; body: string }[] = [];
  const fixtureMail = {
    sent,
    async send(message: { to: string; subject: string; body: string }) {
      if (options.mailFailure) throw new Error('mail failed');
      sent.push(message);
    },
  };
  const recordings = createInMemoryRecordingFileStore();
  const app = createApp({
    sql: nodeSqliteClient(db),
    runtime: webCryptoRuntime(() => new Date(options.nowIso ?? '2026-12-28T00:00:00.000Z')),
    passwordHasher: webCryptoPasswordHasher(FIXTURE_HASH_ITERATIONS),
    secureCookies: false,
    invitationCreatedAt: '2026-12-30T00:00:00.000Z',
    googleClientId: options.googleClientId,
    googleIdTokenVerifier: options.googleIdTokenVerifier,
    mail: fixtureMail,
    recordings,
    publicBaseUrl: options.publicBaseUrl ?? 'https://reply.example.test',
    inquiryServiceState: 'released',
    phoneReceptionState: options.phoneReceptionState ?? 'unreleased',
    notificationWebhookKey: options.notificationWebhookKey,
    notificationFetch: options.notificationFetch,
  });
  return { app, db, recordings, mail: { sent } };
};

export const SIGN_IN_EMAIL = {
  owner: 'owner@example.com',
  staff: 'staff@example.com',
  superAdmin: 'superadmin@example.com',
  otherOwner: 'owner@other-tenant.example',
} as const;

export const signIn = async (
  app: ReturnType<typeof createApp>,
  email: string,
  password = FIXTURE_PASSWORD,
): Promise<string> => {
  const response = await app.request('/api/v1/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const setCookie = response.headers.get('set-cookie') ?? '';
  const match = /sample-kobo_reply_session=([^;]+)/.exec(setCookie);
  if (response.status !== 200 || match?.[1] === undefined) {
    throw new Error(`sign in failed with status ${response.status}`);
  }
  return `sample-kobo_reply_session=${match[1]}`;
};
