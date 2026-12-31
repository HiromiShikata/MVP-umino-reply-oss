import type { Permission } from '../../../entity/permission/Permission';
import type { Role } from '../../../entity/role/Role';
export interface RoleRepository {
  findById(roleId: string): Promise<Role | null>;
  findByTenantAndName(tenantId: string, name: string): Promise<Role | null>;
  listByTenant(tenantId: string): Promise<Role[]>;
  listPermissions(roleId: string): Promise<Permission[]>;
  insert(role: Role, permissions: readonly Permission[]): Promise<void>;
  update(role: Role, permissions: readonly Permission[]): Promise<void>;
  remove(roleId: string): Promise<void>;
  countUsers(roleId: string): Promise<number>;
  userCountsByTenant(tenantId: string): Promise<ReadonlyMap<string, number>>;
}
