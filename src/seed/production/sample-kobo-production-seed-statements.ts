import { PERMISSIONS } from '../../domain/entity/permission/Permission';
import type { RuntimePort } from '../../domain/usecase/adapter-interface/RuntimePort';
import { knowledgeDocumentSeedStatements } from '../knowledge-document/sample-kobo-knowledge-documents';
import { tenantSettingsSeedStatements } from '../tenant-settings/sample-kobo-tenant-settings';

export const SAMPLE_KOBO_PRODUCTION_TENANT_ID = 'tenant-sample-kobo';
export const SAMPLE_KOBO_PRODUCTION_TENANT_NAME = '株式会社星砂ラボ';

const quote = (value: string): string => `'${value.replaceAll("'", "''")}'`;
export const productionSeedStatements = (input: { tenantId: string; now: string }): string[] => [
  `INSERT OR IGNORE INTO tenants (id, name, status, created_at) VALUES (${quote(input.tenantId)}, ${quote(SAMPLE_KOBO_PRODUCTION_TENANT_NAME)}, 'active', ${quote(input.now)});`,
  "INSERT OR IGNORE INTO roles (id, tenant_id, kind, name) VALUES ('role-superadmin', NULL, 'superAdmin', 'SuperAdmin');",
  `INSERT OR IGNORE INTO roles (id, tenant_id, kind, name) VALUES ('role-owner-sample-kobo', ${quote(input.tenantId)}, 'owner', 'Owner');`,
  `INSERT OR IGNORE INTO roles (id, tenant_id, kind, name) VALUES ('role-staff-sample-kobo', ${quote(input.tenantId)}, 'custom', '担当者');`,
  ...PERMISSIONS.map(
    (permission) =>
      `INSERT OR IGNORE INTO role_permissions (role_id, permission) VALUES ('role-owner-sample-kobo', ${quote(permission)});`,
  ),
  "INSERT OR IGNORE INTO role_permissions (role_id, permission) VALUES ('role-staff-sample-kobo', 'InquiryHandling');",
  ...knowledgeDocumentSeedStatements(input.tenantId, input.now),
  ...tenantSettingsSeedStatements(input.tenantId),
];

const normalizedEmail = (email: string): string => {
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new Error('Invalid invitation email');
  return normalized;
};
export const productionAccessSeedStatements = async (input: {
  tenantId: string;
  now: string;
  webOrigin: string;
  superAdminEmail: string;
  ownerEmail: string;
  runtime: RuntimePort;
}): Promise<string[]> => {
  const superAdminEmail = normalizedEmail(input.superAdminEmail);
  const ownerEmail = normalizedEmail(input.ownerEmail);
  if (superAdminEmail === ownerEmail) throw new Error('Invitation emails must differ');
  const unsent = (email: string, roleId: string): string => {
    const emailValue = quote(email);
    return `UPDATE invitations SET status = 'expired' WHERE email = ${emailValue} AND status = 'pending' AND expires_at <= ${quote(input.now)};\nINSERT INTO unsent_invitations (id, tenant_id, email, role_id, created_at) SELECT ${quote(input.runtime.newId())}, ${quote(input.tenantId)}, ${emailValue}, ${quote(roleId)}, ${quote(input.now)} WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = ${emailValue}) AND NOT EXISTS (SELECT 1 FROM unsent_invitations WHERE email = ${emailValue}) AND NOT EXISTS (SELECT 1 FROM invitations WHERE email = ${emailValue} AND status = 'pending' AND expires_at > ${quote(input.now)});`;
  };
  return [
    unsent(superAdminEmail, 'role-superadmin'),
    unsent(ownerEmail, 'role-owner-sample-kobo'),
    `UPDATE web_widgets SET site_code = 'sample-kobo-web', allowed_origins_json = ${quote(JSON.stringify([input.webOrigin]))}, accepting_state = 'accepting' WHERE tenant_id = ${quote(input.tenantId)} AND site_code = 'sample-kobo';`,
    `INSERT OR IGNORE INTO web_widgets (id, tenant_id, site_code, allowed_origins_json, accepting_state) VALUES (${quote(input.runtime.newId())}, ${quote(input.tenantId)}, 'sample-kobo-web', ${quote(JSON.stringify([input.webOrigin]))}, 'accepting');`,
  ];
};
