import type { Organization } from '../../entity/organization/Organization';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { OrganizationRepository } from '../adapter-interface/repository/OrganizationRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';

export const organizationUpdate =
  (deps: {
    readonly organizationRepository: Pick<OrganizationRepository, 'findById' | 'listByTenant' | 'update'>;
    readonly auditLogRepository: AuditLogRepository;
    readonly runtime: RuntimePort;
  }) =>
  async (input: {
    readonly actorUserId: string;
    readonly tenantId: string;
    readonly organizationId: string;
    readonly name: string;
    readonly parentOrganizationId: string | null;
  }): Promise<Result<Organization>> => {
    const current = await deps.organizationRepository.findById(input.organizationId);
    if (current === null || current.tenantId !== input.tenantId) return failure({ code: 'not_found' });
    const name = input.name.trim();
    if (name.length < 1 || name.length > 60)
      return failure({ code: 'invalid_input', message: '組織名は1〜60文字です。' });
    if (input.parentOrganizationId !== null) {
      const parent = await deps.organizationRepository.findById(input.parentOrganizationId);
      if (parent === null || parent.tenantId !== input.tenantId) return failure({ code: 'not_found' });
      const all = await deps.organizationRepository.listByTenant(input.tenantId);
      const byId = new Map(all.map((organization) => [organization.id, organization]));
      for (let ancestor: string | null = parent.id; ancestor !== null; ) {
        if (ancestor === current.id)
          return failure({ code: 'invalid_input', message: '親組織を自分の下の組織にはできません。' });
        ancestor = byId.get(ancestor)?.parentOrganizationId ?? null;
      }
    }
    const organization = await deps.organizationRepository.update({
      ...current,
      name,
      parentOrganizationId: input.parentOrganizationId,
    });
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId: input.tenantId,
      actorUserId: input.actorUserId,
      action: 'organization.update',
      targetType: 'organization',
      targetId: organization.id,
      result: 'success',
    });
    return success(organization);
  };
