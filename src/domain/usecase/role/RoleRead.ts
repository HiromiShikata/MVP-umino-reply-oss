import type { Permission } from '../../entity/permission/Permission';
import type { Role } from '../../entity/role/Role';
import type { RoleRepository } from '../adapter-interface/repository/RoleRepository';
import { failure, type Result, success } from '../Result';

export interface RoleReadView {
  readonly role: Role;
  readonly permissions: readonly Permission[];
}

export const roleRead =
  (deps: { roleRepository: RoleRepository }) =>
  async (tenantId: string, roleId: string): Promise<Result<RoleReadView>> => {
    const role = await deps.roleRepository.findById(roleId);
    if (role === null || role.tenantId !== tenantId) return failure({ code: 'not_found' });
    return success({ role, permissions: await deps.roleRepository.listPermissions(role.id) });
  };
