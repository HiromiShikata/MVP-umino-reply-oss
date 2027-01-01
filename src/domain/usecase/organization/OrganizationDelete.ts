import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { OrganizationRepository } from '../adapter-interface/repository/OrganizationRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';

export const organizationDelete =
  (deps: {
    readonly organizationRepository: Pick<OrganizationRepository, 'findById' | 'usageCount' | 'remove'>;
    readonly auditLogRepository: AuditLogRepository;
    readonly runtime: RuntimePort;
  }) =>
  async (input: {
    readonly actorUserId: string;
    readonly tenantId: string;
    readonly organizationId: string;
  }): Promise<Result<null>> => {
    const organization = await deps.organizationRepository.findById(input.organizationId);
    if (organization === null || organization.tenantId !== input.tenantId) return failure({ code: 'not_found' });
    const usage = await deps.organizationRepository.usageCount(organization.id);
    if (Object.values(usage).some((count) => count > 0))
      return failure({ code: 'conflict', message: '利用中の組織は削除できません。' });
    await deps.organizationRepository.remove(organization.id);
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId: input.tenantId,
      actorUserId: input.actorUserId,
      action: 'organization.delete',
      targetType: 'organization',
      targetId: organization.id,
      result: 'success',
    });
    return success(null);
  };
