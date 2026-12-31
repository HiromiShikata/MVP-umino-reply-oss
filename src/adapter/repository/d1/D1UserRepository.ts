import type { RoleKind } from '../../../domain/entity/role/Role';
import type { User, UserCredential } from '../../../domain/entity/user/User';
import type { UserRepository } from '../../../domain/usecase/adapter-interface/repository/UserRepository';
import type { SqlClient } from '../SqlClient';

interface UserRow {
  id: string;
  tenant_id: string | null;
  role_id: string;
  role_kind: RoleKind;
  email: string;
  display_name: string;
  status: User['status'];
  password_hash: string;
}

const USER_COLUMNS = `u.id, u.tenant_id, u.role_id, r.kind AS role_kind, u.email, u.display_name, u.status, u.password_hash`;
const USER_FROM = `FROM users u JOIN roles r ON r.id = u.role_id`;

const toUser = (row: UserRow): User => ({
  id: row.id,
  tenantId: row.tenant_id,
  roleId: row.role_id,
  roleKind: row.role_kind,
  email: row.email,
  displayName: row.display_name,
  status: row.status,
});

export const d1UserRepository = (sql: SqlClient): UserRepository => ({
  async findById(userId) {
    const row = await sql.first<UserRow>(`SELECT ${USER_COLUMNS} ${USER_FROM} WHERE u.id = ?`, [userId]);
    return row ? toUser(row) : null;
  },
  async findCredentialByEmail(email): Promise<UserCredential | null> {
    const row = await sql.first<UserRow>(`SELECT ${USER_COLUMNS} ${USER_FROM} WHERE u.email = ?`, [email]);
    return row ? { user: toUser(row), passwordHash: row.password_hash } : null;
  },
  async listByTenant(tenantId) {
    const rows = await sql.all<UserRow>(`SELECT ${USER_COLUMNS} ${USER_FROM} WHERE u.tenant_id = ? ORDER BY u.email`, [
      tenantId,
    ]);
    return rows.map(toUser);
  },
  async insert(user, passwordHash) {
    await sql.run(
      'INSERT INTO users (id, tenant_id, role_id, email, display_name, password_hash, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [user.id, user.tenantId, user.roleId, user.email, user.displayName, passwordHash, user.status],
    );
  },
  async updateProfile(userId, displayName, email) {
    await sql.run('UPDATE users SET display_name = ?, email = ? WHERE id = ?', [displayName, email, userId]);
  },
  async updatePasswordHash(userId, passwordHash) {
    await sql.run('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, userId]);
  },
  async update(userId, roleId, status) {
    await sql.run('UPDATE users SET role_id = ?, status = ? WHERE id = ?', [roleId, status, userId]);
  },
  async countActiveOwners(tenantId) {
    const row = await sql.first<{ count: number }>(
      `SELECT COUNT(*) AS count FROM users u JOIN roles r ON r.id = u.role_id WHERE u.tenant_id = ? AND u.status = 'active' AND r.kind = 'owner'`,
      [tenantId],
    );
    return row?.count ?? 0;
  },
  async findByEmail(email) {
    const row = await sql.first<UserRow>(`SELECT ${USER_COLUMNS} ${USER_FROM} WHERE u.email = ?`, [email]);
    return row ? toUser(row) : null;
  },
});
