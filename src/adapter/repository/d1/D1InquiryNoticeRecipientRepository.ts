import type { Organization } from '../../../domain/entity/organization/Organization';
import { inquiryHandlingUsers } from '../../../domain/policy/InquiryVisibility';
import type { SqlClient } from '../SqlClient';
import { listD1InquiryHandlingUsers } from './D1InquiryRepository';

export interface InquiryNoticeRecipient {
  readonly email: string;
  readonly displayName: string;
}

export const d1InquiryNoticeRecipientRepository = (input: { readonly sql: SqlClient }) => ({
  async listNoticeRecipients(inquiryId: string): Promise<readonly InquiryNoticeRecipient[]> {
    const inquiry = await input.sql.first<{ tenant_id: string; organization_id: string | null }>(
      'SELECT tenant_id, organization_id FROM inquiries WHERE id = ?',
      [inquiryId],
    );
    if (inquiry === null) return [];
    const organizations = await input.sql.all<{
      id: string;
      tenant_id: string;
      parent_organization_id: string | null;
      name: string;
    }>('SELECT id, tenant_id, parent_organization_id, name FROM organizations WHERE tenant_id = ?', [
      inquiry.tenant_id,
    ]);
    const candidates = await listD1InquiryHandlingUsers(input.sql, inquiry.tenant_id, 'email');
    const domainOrganizations: Organization[] = organizations.map((organization) => ({
      id: organization.id,
      tenantId: organization.tenant_id,
      parentOrganizationId: organization.parent_organization_id,
      name: organization.name,
    }));
    return inquiryHandlingUsers({
      users: candidates,
      organizations: domainOrganizations,
      inquiryOrganizationId: inquiry.organization_id,
    }).map((user) => ({ email: user.email, displayName: user.displayName }));
  },
});
