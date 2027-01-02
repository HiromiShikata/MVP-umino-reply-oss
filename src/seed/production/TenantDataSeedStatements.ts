import { PERMISSIONS } from '../../domain/entity/permission/Permission';
import type { RuntimePort } from '../../domain/usecase/adapter-interface/RuntimePort';
import type { TenantData } from './TenantData';

const quote = (value: string): string => `'${value.replaceAll("'", "''")}'`;

const normalizedEmail = (email: string): string => {
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new Error('Invalid invitation email');
  return normalized;
};

export const tenantDataSeedStatements = (input: {
  readonly data: TenantData;
  readonly productName: string;
  readonly now: string;
  readonly superAdminEmail: string;
  readonly ownerEmail: string;
  readonly runtime: RuntimePort;
}): string[] => {
  const slug = input.data.tenant.slug;
  const tenantId = `tenant-${slug}`;
  const ownerRoleId = `role-owner-${slug}`;
  const staffRoleId = `role-staff-${slug}`;
  const superAdminEmail = normalizedEmail(input.superAdminEmail);
  const ownerEmail = normalizedEmail(input.ownerEmail);
  if (superAdminEmail === ownerEmail) throw new Error('Invitation emails must differ');
  const unsent = (email: string, roleId: string): string => {
    const emailValue = quote(email);
    return `UPDATE invitations SET status = 'expired' WHERE email = ${emailValue} AND status = 'pending' AND expires_at <= ${quote(input.now)};\nINSERT INTO unsent_invitations (id, tenant_id, email, role_id, created_at) SELECT ${quote(input.runtime.newId())}, ${quote(tenantId)}, ${emailValue}, ${quote(roleId)}, ${quote(input.now)} WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = ${emailValue}) AND NOT EXISTS (SELECT 1 FROM unsent_invitations WHERE email = ${emailValue}) AND NOT EXISTS (SELECT 1 FROM invitations WHERE email = ${emailValue} AND status = 'pending' AND expires_at > ${quote(input.now)});`;
  };
  const { botProfile, webWidget, phoneLine } = input.data;
  const allowedOrigins = quote(JSON.stringify([webWidget.allowedOrigin]));
  const businessHours = quote(JSON.stringify(phoneLine.businessHours));
  return [
    `INSERT OR IGNORE INTO tenants (id, name, status, created_at) VALUES (${quote(tenantId)}, ${quote(input.data.tenant.name)}, 'active', ${quote(input.now)});`,
    "INSERT OR IGNORE INTO roles (id, tenant_id, kind, name) VALUES ('role-superadmin', NULL, 'superAdmin', 'SuperAdmin');",
    `INSERT OR IGNORE INTO roles (id, tenant_id, kind, name) VALUES (${quote(ownerRoleId)}, ${quote(tenantId)}, 'owner', 'Owner');`,
    `INSERT OR IGNORE INTO roles (id, tenant_id, kind, name) VALUES (${quote(staffRoleId)}, ${quote(tenantId)}, 'custom', '担当者');`,
    ...PERMISSIONS.map(
      (permission) =>
        `INSERT OR IGNORE INTO role_permissions (role_id, permission) VALUES (${quote(ownerRoleId)}, ${quote(permission)});`,
    ),
    `INSERT OR IGNORE INTO role_permissions (role_id, permission) VALUES (${quote(staffRoleId)}, 'InquiryHandling');`,
    ...input.data.knowledgeDocuments.map(
      (document, index) =>
        `INSERT OR IGNORE INTO knowledge_documents (id, tenant_id, organization_id, title, body, source_url, status, updated_at) VALUES (${quote(`knowledge-seed-${String(index + 1).padStart(2, '0')}`)}, ${quote(tenantId)}, NULL, ${quote(document.title)}, ${quote(document.body)}, ${quote(document.sourceUrl)}, 'published', ${quote(input.now)});`,
    ),
    `INSERT OR IGNORE INTO bot_profiles (tenant_id, bot_name, company_name, icon_storage_key, first_greeting, accent_color, icon_data_url) VALUES (${quote(tenantId)}, ${quote(input.productName)}, ${quote(botProfile.companyName)}, NULL, ${quote(botProfile.firstGreeting)}, ${quote(botProfile.accentColor)}, NULL);`,
    `INSERT OR IGNORE INTO web_widgets (id, tenant_id, site_code, allowed_origins_json, accepting_state) VALUES (${quote(`widget-${slug}`)}, ${quote(tenantId)}, ${quote(webWidget.siteCode)}, ${allowedOrigins}, 'accepting');`,
    `INSERT OR IGNORE INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination, greeting_text, recording_consent_text, transcript_consent_text) VALUES (${quote(`phone-${slug}`)}, ${quote(tenantId)}, NULL, ${businessHours}, ${quote(phoneLine.outOfHoursGuidance)}, NULL, ${quote(phoneLine.greetingText)}, ${quote(phoneLine.recordingConsentText)}, ${quote(phoneLine.transcriptConsentText)});`,
    unsent(superAdminEmail, 'role-superadmin'),
    unsent(ownerEmail, ownerRoleId),
  ];
};
