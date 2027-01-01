import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { webCryptoPasswordHasher } from '../src/adapter/crypto/WebCryptoPasswordHasher';
import { PERMISSIONS } from '../src/domain/entity/permission/Permission';
import { knowledgeDocumentSeedStatements } from '../src/seed/knowledge-document/sample-kobo-knowledge-documents';
import { tenantSettingsSeedStatements } from '../src/seed/tenant-settings/sample-kobo-tenant-settings';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const localDir = resolve(root, '.local');
const accountsPath = resolve(localDir, 'seed-accounts.json');
const sqlPath = resolve(localDir, 'seed.sql');

if (!process.argv.includes('--local')) {
  console.error('seed-local refuses to run without --local.');
  process.exit(1);
}

const persistToOptionIndex = process.argv.indexOf('--persist-to');
const persistTo = persistToOptionIndex === -1 ? null : process.argv[persistToOptionIndex + 1];
if (persistToOptionIndex !== -1 && (!persistTo || persistTo.startsWith('--'))) {
  console.error('--persist-to requires a directory.');
  process.exit(1);
}
const persistToAbsolutePath = persistTo ? resolve(process.cwd(), persistTo) : null;

mkdirSync(localDir, { recursive: true });

type SeedAccounts = Record<'superAdmin' | 'owner' | 'staff', { email: string; password: string }>;

const EMAILS = {
  superAdmin: 'superadmin@example.com',
  owner: 'owner@example.com',
  staff: 'staff@example.com',
} as const;

const accounts: SeedAccounts = existsSync(accountsPath)
  ? (JSON.parse(readFileSync(accountsPath, 'utf8')) as SeedAccounts)
  : {
      superAdmin: { email: EMAILS.superAdmin, password: randomBytes(18).toString('base64url') },
      owner: { email: EMAILS.owner, password: randomBytes(18).toString('base64url') },
      staff: { email: EMAILS.staff, password: randomBytes(18).toString('base64url') },
    };
writeFileSync(accountsPath, JSON.stringify(accounts, null, 2), { mode: 0o600 });

const hasher = webCryptoPasswordHasher();
const quote = (value: string): string => `'${value.replaceAll("'", "''")}'`;
const hashes = {
  superAdmin: await hasher.hash(accounts.superAdmin.password),
  owner: await hasher.hash(accounts.owner.password),
  staff: await hasher.hash(accounts.staff.password),
};

const TENANT = 'tenant-sample-kobo';
const now = '2026-12-28T00:00:00.000Z';

const statements: string[] = [
  `INSERT OR IGNORE INTO tenants (id, name, status, created_at) VALUES (${quote(TENANT)}, '株式会社星砂ラボ', 'active', ${quote(now)});`,
  "INSERT OR IGNORE INTO roles (id, tenant_id, kind, name) VALUES ('role-superadmin', NULL, 'superAdmin', 'SuperAdmin');",
  `INSERT OR IGNORE INTO roles (id, tenant_id, kind, name) VALUES ('role-owner-sample-kobo', ${quote(TENANT)}, 'owner', 'Owner');`,
  `INSERT OR IGNORE INTO roles (id, tenant_id, kind, name) VALUES ('role-staff-sample-kobo', ${quote(TENANT)}, 'custom', '担当者');`,
  ...PERMISSIONS.map(
    (permission) =>
      `INSERT OR IGNORE INTO role_permissions (role_id, permission) VALUES ('role-owner-sample-kobo', ${quote(permission)});`,
  ),
  "INSERT OR IGNORE INTO role_permissions (role_id, permission) VALUES ('role-staff-sample-kobo', 'InquiryHandling');",
  `INSERT OR IGNORE INTO organizations (id, tenant_id, parent_organization_id, name) VALUES ('org-hq', ${quote(TENANT)}, NULL, '本社');`,
  `INSERT OR IGNORE INTO organizations (id, tenant_id, parent_organization_id, name) VALUES ('org-sales', ${quote(TENANT)}, 'org-hq', '営業部');`,
  `INSERT OR IGNORE INTO organizations (id, tenant_id, parent_organization_id, name) VALUES ('org-production', ${quote(TENANT)}, 'org-hq', '制作部');`,
  `INSERT INTO users (id, tenant_id, role_id, email, display_name, password_hash, status) VALUES ('user-super-admin', NULL, 'role-superadmin', ${quote(EMAILS.superAdmin)}, 'システム管理者', ${quote(hashes.superAdmin)}, 'active') ON CONFLICT(id) DO UPDATE SET password_hash = excluded.password_hash;`,
  `INSERT INTO users (id, tenant_id, role_id, email, display_name, password_hash, status) VALUES ('user-owner', ${quote(TENANT)}, 'role-owner-sample-kobo', ${quote(EMAILS.owner)}, 'オーナー', ${quote(hashes.owner)}, 'active') ON CONFLICT(id) DO UPDATE SET password_hash = excluded.password_hash;`,
  `INSERT INTO users (id, tenant_id, role_id, email, display_name, password_hash, status) VALUES ('user-staff', ${quote(TENANT)}, 'role-staff-sample-kobo', ${quote(EMAILS.staff)}, '担当者', ${quote(hashes.staff)}, 'active') ON CONFLICT(id) DO UPDATE SET password_hash = excluded.password_hash;`,
  "INSERT OR IGNORE INTO user_viewable_organizations (user_id, organization_id) VALUES ('user-staff', 'org-production');",
  ...knowledgeDocumentSeedStatements(TENANT, now),
  ...tenantSettingsSeedStatements(TENANT),
];

writeFileSync(sqlPath, `${statements.join('\n')}\n`);
const wranglerArguments = ['wrangler', 'd1', 'execute', 'sample-kobo-reply', '--local', `--file=${sqlPath}`];
if (persistToAbsolutePath) {
  wranglerArguments.push('--persist-to', persistToAbsolutePath);
}
execFileSync('npx', wranglerArguments, {
  cwd: root,
  stdio: 'inherit',
});
console.log(`Seeded local database. Sign-in accounts and generated passwords: ${accountsPath}`);
