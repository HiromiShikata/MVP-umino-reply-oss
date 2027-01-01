import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { InquiryDependencies } from './inquirySupport';
import { inquiryOrganizationIds } from './inquirySupport';
export const inquiryMessageErrorReport =
  (deps: InquiryDependencies & { runtime: RuntimePort; auditLogRepository: AuditLogRepository }) =>
  async (input: {
    actor: AuthenticatedActor;
    tenantId: string;
    inquiryId: string;
    messageId: string;
    reason: string;
  }) => {
    if (
      (await deps.inquiryRepository.find({
        tenantId: input.tenantId,
        inquiryId: input.inquiryId,
        organizationIds: await inquiryOrganizationIds(deps, input.actor),
      })) === null
    )
      return false;
    const message = (await deps.inquiryRepository.listMessages(input.inquiryId)).find(
      (value) => value.id === input.messageId && value.sender === 'ai',
    );
    if (!message) return false;
    await deps.inquiryRepository.reportError({
      id: deps.runtime.newId(),
      messageId: input.messageId,
      inquiryId: input.inquiryId,
      reason: input.reason,
      userId: input.actor.userId,
      occurredAt: deps.runtime.nowIso(),
    });
    await deps.auditLogRepository.append({
      id: deps.runtime.newId(),
      tenantId: input.tenantId,
      actorUserId: input.actor.userId,
      action: 'inquiry.answer.errorReport',
      targetType: 'inquiry_message',
      targetId: input.messageId,
      result: 'success',
      occurredAt: deps.runtime.nowIso(),
    });
    return true;
  };
