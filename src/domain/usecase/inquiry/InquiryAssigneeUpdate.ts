import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { InquiryDependencies } from './inquirySupport';
import { inquiryCandidates, inquiryOrganizationIds } from './inquirySupport';
export const inquiryAssigneeUpdate =
  (deps: InquiryDependencies & { runtime: RuntimePort; auditLogRepository: AuditLogRepository }) =>
  async (input: { actor: AuthenticatedActor; tenantId: string; inquiryId: string; assigneeUserId: string | null }) => {
    const inquiry = await deps.inquiryRepository.find({
      tenantId: input.tenantId,
      inquiryId: input.inquiryId,
      organizationIds: await inquiryOrganizationIds(deps, input.actor),
    });
    if (inquiry === null) return 'not_found' as const;
    if (
      input.assigneeUserId !== null &&
      !(await inquiryCandidates(deps, input.tenantId, inquiry.organizationId)).some(
        (user) => user.userId === input.assigneeUserId,
      )
    )
      return 'invalid_input' as const;
    await deps.inquiryRepository.updateAssignee(input.inquiryId, input.assigneeUserId);
    await deps.auditLogRepository.append({
      id: deps.runtime.newId(),
      tenantId: input.tenantId,
      actorUserId: input.actor.userId,
      action: 'inquiry.assignee.update',
      targetType: 'inquiry',
      targetId: input.inquiryId,
      result: 'success',
      occurredAt: deps.runtime.nowIso(),
    });
    return 'ok' as const;
  };
