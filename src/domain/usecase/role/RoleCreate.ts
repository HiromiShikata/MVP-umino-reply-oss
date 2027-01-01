import type { Permission } from '../../entity/permission/Permission';
import type { Role } from '../../entity/role/Role';
import { holdsAllPermissions } from '../../policy/PermissionSubset';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { RoleRepository } from '../adapter-interface/repository/RoleRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';
export const roleCreate =
  (deps: { roleRepository: RoleRepository; auditLogRepository: AuditLogRepository; runtime: RuntimePort }) =>
  async (
    actorUserId: string,
    tenantId: string,
    name: string,
    permissions: readonly Permission[],
    actorPermissions: readonly Permission[],
  ): Promise<Result<Role>> => {
    const trimmed = name.trim();
    if (!holdsAllPermissions(actorPermissions, permissions)) return failure({ code: 'forbidden' });
    if (trimmed.length === 0) return failure({ code: 'invalid_input', message: 'ロールの名前を入力してください。' });
    if (permissions.length === 0)
      return failure({ code: 'invalid_input', message: 'できることを 1 つ以上選んでください。' });
    if (new Set(permissions).size !== permissions.length)
      return failure({ code: 'invalid_input', message: '同じできることを重ねて選べません。' });
    if (await deps.roleRepository.findByTenantAndName(tenantId, trimmed))
      return failure({ code: 'conflict', message: '同じ名前のロールがあります。' });
    const role: Role = { id: deps.runtime.newId(), tenantId, kind: 'custom', name: trimmed };
    await deps.roleRepository.insert(role, permissions);
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId,
      actorUserId,
      action: 'role.create',
      targetType: 'role',
      targetId: role.id,
      result: 'success',
    });
    return success(role);
  };
