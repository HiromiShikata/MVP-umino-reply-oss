import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { InquiryDependencies } from './inquirySupport';
import { inquiryOrganizationIds } from './inquirySupport';
export const inquiryHandoffUpdate =
  (deps: InquiryDependencies & { runtime: RuntimePort; auditLogRepository: AuditLogRepository }) =>
  async (input: { actor: AuthenticatedActor; tenantId: string; inquiryId: string; status: string }) => {
    if (
      (await deps.inquiryRepository.find({
        tenantId: input.tenantId,
        inquiryId: input.inquiryId,
        organizationIds: await inquiryOrganizationIds(deps, input.actor),
      })) === null
    )
      return 'not_found' as const;
    if (!(await deps.inquiryRepository.hasHandoff(input.inquiryId))) return 'conflict' as const;
    await deps.inquiryRepository.updateHandoff(input.inquiryId, input.status);
    await deps.auditLogRepository.append({
      id: deps.runtime.newId(),
      tenantId: input.tenantId,
      actorUserId: input.actor.userId,
      action: 'inquiry.handoff.update',
      targetType: 'inquiry',
      targetId: input.inquiryId,
      result: 'success',
      occurredAt: deps.runtime.nowIso(),
    });
    return 'ok' as const;
  };
