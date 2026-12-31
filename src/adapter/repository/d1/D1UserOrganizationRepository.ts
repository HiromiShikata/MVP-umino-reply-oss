import type { UserOrganizationRepository } from '../../../domain/usecase/adapter-interface/repository/UserOrganizationRepository';
import type { SqlClient } from '../SqlClient';
export const d1UserOrganizationRepository = (sql: SqlClient): UserOrganizationRepository => ({
  async listOrganizationIdsByUser(userId) {
    return (
      await sql.all<{ organization_id: string }>(
        'SELECT organization_id FROM user_organizations WHERE user_id = ? ORDER BY rowid',
        [userId],
      )
    ).map((row) => row.organization_id);
  },
  async replaceForUser(userId, organizationIds) {
    await sql.run('DELETE FROM user_organizations WHERE user_id = ?', [userId]);
    for (const organizationId of organizationIds)
      await sql.run('INSERT INTO user_organizations (user_id, organization_id) VALUES (?, ?)', [
        userId,
        organizationId,
      ]);
  },
});
