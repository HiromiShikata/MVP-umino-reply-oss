import type { Permission } from '../../entity/permission/Permission';
import { holdsAllPermissions } from '../../policy/PermissionSubset';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { RoleRepository } from '../adapter-interface/repository/RoleRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';

export const roleDelete =
  (deps: { roleRepository: RoleRepository; auditLogRepository: AuditLogRepository; runtime: RuntimePort }) =>
  async (input: {
    actorUserId: string;
    actorPermissions: readonly Permission[];
    tenantId: string;
    roleId: string;
  }): Promise<Result<null>> => {
    const role = await deps.roleRepository.findById(input.roleId);
    if (role === null || role.tenantId !== input.tenantId) return failure({ code: 'not_found' });
    if (role.kind !== 'custom') return failure({ code: 'conflict', message: '固定ロールは削除できません。' });
    const permissions = await deps.roleRepository.listPermissions(role.id);
    if (!holdsAllPermissions(input.actorPermissions, permissions)) return failure({ code: 'forbidden' });
    if ((await deps.roleRepository.countUsers(role.id)) > 0)
      return failure({ code: 'conflict', message: '利用中のロールは削除できません。' });
    await deps.roleRepository.remove(role.id);
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId: role.tenantId,
      actorUserId: input.actorUserId,
      action: 'role.delete',
      targetType: 'role',
      targetId: role.id,
      result: 'success',
    });
    return success(null);
  };
