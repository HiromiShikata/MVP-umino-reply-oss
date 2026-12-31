import type { Permission } from '../../entity/permission/Permission';
import type { Role } from '../../entity/role/Role';
import { holdsAllPermissions } from '../../policy/PermissionSubset';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { RoleRepository } from '../adapter-interface/repository/RoleRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';

export const roleUpdate =
  (deps: { roleRepository: RoleRepository; auditLogRepository: AuditLogRepository; runtime: RuntimePort }) =>
  async (input: {
    actorUserId: string;
    actorPermissions: readonly Permission[];
    tenantId: string;
    roleId: string;
    name: string;
    permissions: readonly Permission[];
  }): Promise<Result<{ role: Role; permissions: readonly Permission[] }>> => {
    const role = await deps.roleRepository.findById(input.roleId);
    if (role === null || role.tenantId !== input.tenantId) return failure({ code: 'not_found' });
    if (role.kind !== 'custom') return failure({ code: 'conflict', message: '固定ロールは変更できません。' });
    const oldPermissions = await deps.roleRepository.listPermissions(role.id);
    if (
      !holdsAllPermissions(input.actorPermissions, oldPermissions) ||
      !holdsAllPermissions(input.actorPermissions, input.permissions)
    )
      return failure({ code: 'forbidden' });
    const name = input.name.trim();
    if (name.length < 1 || name.length > 60)
      return failure({ code: 'invalid_input', message: 'ロール名は1〜60文字です。' });
    const existing = await deps.roleRepository.findByTenantAndName(role.tenantId, name);
    if (existing !== null && existing.id !== role.id)
      return failure({ code: 'conflict', message: '同じ名前のロールがあります。' });
    const next = { ...role, name };
    await deps.roleRepository.update(next, input.permissions);
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId: role.tenantId,
      actorUserId: input.actorUserId,
      action: 'role.update',
      targetType: 'role',
      targetId: role.id,
      result: 'success',
    });
    return success({ role: next, permissions: input.permissions });
  };
