import type { Permission } from '../../entity/permission/Permission';
import type { Role } from '../../entity/role/Role';
import type { RoleRepository } from '../adapter-interface/repository/RoleRepository';

export interface RoleWithPermissions {
  readonly role: Role;
  readonly permissions: readonly Permission[];
}

export const roleList =
  (deps: { readonly roleRepository: RoleRepository }) =>
  async (tenantId: string): Promise<RoleWithPermissions[]> => {
    const roles = await deps.roleRepository.listByTenant(tenantId);
    return Promise.all(
      roles.map(async (role) => ({ role, permissions: await deps.roleRepository.listPermissions(role.id) })),
    );
  };
