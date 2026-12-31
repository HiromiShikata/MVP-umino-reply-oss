import type { UnsentInvitationRepository } from '../../../domain/usecase/adapter-interface/repository/UnsentInvitationRepository';
import type { SqlClient } from '../SqlClient';

interface UnsentInvitationRow {
  id: string;
  tenant_id: string;
  email: string;
  role_id: string;
  created_at: string;
  sent_at: string | null;
}
export const d1UnsentInvitationRepository = (sql: SqlClient): UnsentInvitationRepository => ({
  async list() {
    const rows = await sql.all<UnsentInvitationRow>(
      'SELECT id, tenant_id, email, role_id, created_at, sent_at FROM unsent_invitations ORDER BY id',
    );
    return rows.map((row) => ({
      id: row.id,
      tenantId: row.tenant_id,
      email: row.email,
      roleId: row.role_id,
      createdAt: row.created_at,
      sentAt: row.sent_at,
    }));
  },
  async markSent(id, sentAt) {
    await sql.run('UPDATE unsent_invitations SET sent_at = ? WHERE id = ?', [sentAt, id]);
  },
  async delete(id) {
    await sql.run('DELETE FROM unsent_invitations WHERE id = ?', [id]);
  },
});
