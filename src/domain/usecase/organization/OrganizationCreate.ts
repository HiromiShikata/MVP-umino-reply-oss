import type { Organization } from '../../entity/organization/Organization';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { OrganizationRepository } from '../adapter-interface/repository/OrganizationRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';

export const organizationCreate =
  (deps: {
    readonly organizationRepository: Pick<OrganizationRepository, 'findById' | 'insert'>;
    readonly auditLogRepository: AuditLogRepository;
    readonly runtime: RuntimePort;
  }) =>
  async (input: {
    readonly actorUserId: string;
    readonly tenantId: string;
    readonly name: string;
    readonly parentOrganizationId: string | null;
  }): Promise<Result<Organization>> => {
    const name = input.name.trim();
    if (name.length < 1 || name.length > 60)
      return failure({ code: 'invalid_input', message: '組織名は1〜60文字です。' });
    if (input.parentOrganizationId !== null) {
      const parent = await deps.organizationRepository.findById(input.parentOrganizationId);
      if (parent === null || parent.tenantId !== input.tenantId) return failure({ code: 'not_found' });
    }
    const organization = await deps.organizationRepository.insert({
      id: deps.runtime.newId(),
      tenantId: input.tenantId,
      parentOrganizationId: input.parentOrganizationId,
      name,
    });
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId: input.tenantId,
      actorUserId: input.actorUserId,
      action: 'organization.create',
      targetType: 'organization',
      targetId: organization.id,
      result: 'success',
    });
    return success(organization);
  };
