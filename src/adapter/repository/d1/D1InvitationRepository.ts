import type { Invitation, InvitationStatus } from '../../../domain/entity/invitation/Invitation';
import type { InvitationRepository } from '../../../domain/usecase/adapter-interface/repository/InvitationRepository';
import type { SqlClient } from '../SqlClient';

interface InvitationRow {
  id: string;
  unsent_invitation_id: string | null;
  tenant_id: string;
  email: string;
  role_id: string;
  token_hash: string;
  status: InvitationStatus;
  expires_at: string;
  created_at: string;
}
const toInvitation = (row: InvitationRow): Invitation => ({
  id: row.id,
  unsentInvitationId: row.unsent_invitation_id,
  tenantId: row.tenant_id,
  email: row.email,
  roleId: row.role_id,
  tokenHash: row.token_hash,
  status: row.status,
  expiresAt: row.expires_at,
  createdAt: row.created_at,
});
export const d1InvitationRepository = (sql: SqlClient): InvitationRepository => ({
  async insert(value) {
    await sql.run(
      'INSERT INTO invitations (id, unsent_invitation_id, tenant_id, email, role_id, token_hash, status, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        value.id,
        value.unsentInvitationId ?? null,
        value.tenantId,
        value.email,
        value.roleId,
        value.tokenHash,
        value.status,
        value.expiresAt,
        value.createdAt,
      ],
    );
  },
  async delete(id) {
    await sql.run('DELETE FROM invitations WHERE id = ?', [id]);
  },
  async findByTokenHash(tokenHash) {
    const row = await sql.first<InvitationRow>(
      'SELECT id, unsent_invitation_id, tenant_id, email, role_id, token_hash, status, expires_at, created_at FROM invitations WHERE token_hash = ?',
      [tokenHash],
    );
    return row ? toInvitation(row) : null;
  },
  async findPendingByEmail(email) {
    const row = await sql.first<InvitationRow>(
      "SELECT id, unsent_invitation_id, tenant_id, email, role_id, token_hash, status, expires_at, created_at FROM invitations WHERE email = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1",
      [email],
    );
    return row ? toInvitation(row) : null;
  },
  async listByTenant(tenantId) {
    const rows = await sql.all<InvitationRow>(
      'SELECT id, unsent_invitation_id, tenant_id, email, role_id, token_hash, status, expires_at, created_at FROM invitations WHERE tenant_id = ? ORDER BY expires_at ASC, id ASC',
      [tenantId],
    );
    return rows.map(toInvitation);
  },
  async markAccepted(id) {
    await sql.run("UPDATE invitations SET status = 'accepted' WHERE id = ?", [id]);
    await sql.run(
      "UPDATE invitations SET status = 'accepted' WHERE email = (SELECT email FROM invitations WHERE id = ?) AND status = 'pending' AND id != ?",
      [id, id],
    );
  },
  async addOrganizations(invitationId, organizationIds) {
    for (const organizationId of organizationIds)
      await sql.run('INSERT INTO invitation_organizations (invitation_id, organization_id) VALUES (?, ?)', [
        invitationId,
        organizationId,
      ]);
  },
  async listOrganizationIds(invitationId) {
    return (
      await sql.all<{ organization_id: string }>(
        'SELECT organization_id FROM invitation_organizations WHERE invitation_id = ? ORDER BY organization_id',
        [invitationId],
      )
    ).map((row) => row.organization_id);
  },
});
