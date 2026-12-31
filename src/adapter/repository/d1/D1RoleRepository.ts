import { isPermission, type Permission } from '../../../domain/entity/permission/Permission';
import type { Role, RoleKind } from '../../../domain/entity/role/Role';
import type { RoleRepository } from '../../../domain/usecase/adapter-interface/repository/RoleRepository';
import type { SqlClient } from '../SqlClient';

interface RoleRow {
  id: string;
  tenant_id: string | null;
  kind: RoleKind;
  name: string;
}

const toRole = (row: RoleRow): Role => ({ id: row.id, tenantId: row.tenant_id, kind: row.kind, name: row.name });

export const d1RoleRepository = (sql: SqlClient): RoleRepository => ({
  async findById(roleId) {
    const row = await sql.first<RoleRow>('SELECT id, tenant_id, kind, name FROM roles WHERE id = ?', [roleId]);
    return row ? toRole(row) : null;
  },
  async findByTenantAndName(tenantId, name) {
    const row = await sql.first<RoleRow>(
      'SELECT id, tenant_id, kind, name FROM roles WHERE tenant_id = ? AND name = ?',
      [tenantId, name],
    );
    return row ? toRole(row) : null;
  },
  async listByTenant(tenantId) {
    const rows = await sql.all<RoleRow>(
      'SELECT id, tenant_id, kind, name FROM roles WHERE tenant_id = ? ORDER BY kind, name',
      [tenantId],
    );
    return rows.map(toRole);
  },
  async listPermissions(roleId) {
    const rows = await sql.all<{ permission: string }>(
      'SELECT permission FROM role_permissions WHERE role_id = ? ORDER BY permission',
      [roleId],
    );
    return rows.map((row) => row.permission).filter((value): value is Permission => isPermission(value));
  },
  async update(role, permissions) {
    await sql.run('UPDATE roles SET name = ? WHERE id = ?', [role.name, role.id]);
    await sql.run('DELETE FROM role_permissions WHERE role_id = ?', [role.id]);
    for (const permission of permissions)
      await sql.run('INSERT INTO role_permissions (role_id, permission) VALUES (?, ?)', [role.id, permission]);
  },
  async remove(roleId) {
    await sql.run('DELETE FROM role_permissions WHERE role_id = ?', [roleId]);
    await sql.run('DELETE FROM roles WHERE id = ?', [roleId]);
  },
  async userCountsByTenant(tenantId) {
    const rows = await sql.all<{ id: string; n: number }>(
      'SELECT role_id id, COUNT(*) n FROM users WHERE tenant_id = ? GROUP BY role_id',
      [tenantId],
    );
    return new Map(rows.map((row) => [row.id, row.n]));
  },
  async countUsers(roleId) {
    const row = await sql.first<{ n: number }>('SELECT COUNT(*) n FROM users WHERE role_id = ?', [roleId]);
    return row?.n ?? 0;
  },
  async insert(role, permissions) {
    await sql.run('INSERT INTO roles (id, tenant_id, kind, name) VALUES (?, ?, ?, ?)', [
      role.id,
      role.tenantId,
      role.kind,
      role.name,
    ]);
    for (const permission of permissions) {
      await sql.run('INSERT INTO role_permissions (role_id, permission) VALUES (?, ?)', [role.id, permission]);
    }
  },
});
