import type { RoleKind } from '../../../domain/entity/role/Role';
import type { Session } from '../../../domain/entity/session/Session';
import type { User } from '../../../domain/entity/user/User';
import type { SessionRepository } from '../../../domain/usecase/adapter-interface/repository/SessionRepository';
import type { SqlClient } from '../SqlClient';

interface SessionUserRow {
  id: string;
  tenant_id: string | null;
  role_id: string;
  role_kind: RoleKind;
  email: string;
  display_name: string;
  status: User['status'];
}

export const d1SessionRepository = (sql: SqlClient): SessionRepository => ({
  async insert(session: Session) {
    await sql.run('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)', [
      session.tokenHash,
      session.userId,
      session.expiresAt,
      session.createdAt,
    ]);
  },
  async findActiveUserByTokenHash(tokenHash, nowIso) {
    const row = await sql.first<SessionUserRow>(
      `SELECT u.id, u.tenant_id, u.role_id, r.kind AS role_kind, u.email, u.display_name, u.status
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       JOIN roles r ON r.id = u.role_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
      [tokenHash, nowIso],
    );
    if (row === null) {
      return null;
    }
    return {
      id: row.id,
      tenantId: row.tenant_id,
      roleId: row.role_id,
      roleKind: row.role_kind,
      email: row.email,
      displayName: row.display_name,
      status: row.status,
    };
  },
  async deleteByTokenHash(tokenHash) {
    await sql.run('DELETE FROM sessions WHERE token_hash = ?', [tokenHash]);
  },
  async deleteByUserId(userId) {
    await sql.run('DELETE FROM sessions WHERE user_id = ?', [userId]);
  },
  async deleteOthersByUserId(userId, keptTokenHash) {
    await sql.run('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', [userId, keptTokenHash]);
  },
});
