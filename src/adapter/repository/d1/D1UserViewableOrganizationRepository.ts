import type { UserViewableOrganizationRepository } from '../../../domain/usecase/adapter-interface/repository/UserViewableOrganizationRepository';
import type { SqlClient } from '../SqlClient';

export const d1UserViewableOrganizationRepository = (sql: SqlClient): UserViewableOrganizationRepository => ({
  async listOrganizationIdsByUser(userId) {
    const rows = await sql.all<{ organization_id: string }>(
      'SELECT organization_id FROM user_viewable_organizations WHERE user_id = ? ORDER BY organization_id',
      [userId],
    );
    return rows.map((row) => row.organization_id);
  },
  async replaceForUser(userId, organizationIds) {
    await sql.run('DELETE FROM user_viewable_organizations WHERE user_id = ?', [userId]);
    for (const organizationId of organizationIds) {
      await sql.run('INSERT INTO user_viewable_organizations (user_id, organization_id) VALUES (?, ?)', [
        userId,
        organizationId,
      ]);
    }
  },
});
