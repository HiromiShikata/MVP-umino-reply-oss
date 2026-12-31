import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { MailPort } from '../adapter-interface/MailPort';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { InquiryDependencies } from './inquirySupport';
import { inquiryOrganizationIds } from './inquirySupport';

export const inquiryMessageReply =
  (deps: InquiryDependencies & { runtime: RuntimePort; auditLogRepository: AuditLogRepository; mailPort: MailPort }) =>
  async (input: { actor: AuthenticatedActor; tenantId: string; inquiryId: string; body: string }) => {
    if (
      (await deps.inquiryRepository.find({
        tenantId: input.tenantId,
        inquiryId: input.inquiryId,
        organizationIds: await inquiryOrganizationIds(deps, input.actor),
      })) === null
    )
      return null;
    const id = deps.runtime.newId();
    const createdAt = deps.runtime.nowIso();
    await deps.inquiryRepository.insertMessage({ id, inquiryId: input.inquiryId, body: input.body, createdAt });
    const log = (result: 'success' | 'failure', action = 'inquiry.reply') =>
      deps.auditLogRepository.append({
        id: deps.runtime.newId(),
        tenantId: input.tenantId,
        actorUserId: input.actor.userId,
        action,
        targetType: 'inquiry',
        targetId: input.inquiryId,
        result,
        occurredAt: deps.runtime.nowIso(),
      });
    await log('success');
    const handoff = await deps.inquiryRepository.findHandoff(input.inquiryId);
    let mailed = false;
    if (handoff?.contactEmail)
      try {
        await deps.mailPort.send({
          kind: 'visitorReply',
          to: handoff.contactEmail,
          subject: 'お問い合わせへの回答',
          body: input.body,
        });
        mailed = true;
      } catch (error) {
        console.error(error);
        await log('failure', 'inquiry.reply.mail');
      }
    return { id, createdAt, mailed };
  };
