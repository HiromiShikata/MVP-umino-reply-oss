import { cooldownUntilOf, type PhoneNumberAssignment } from '../../entity/phone-number-pool/PhoneNumberPool';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { PhoneNumberPoolRepository } from '../adapter-interface/repository/PhoneNumberPoolRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { type Result, success } from '../Result';

export type PhoneNumberReclaimOutcome =
  { readonly status: 'reclaimed'; readonly assignment: PhoneNumberAssignment } | { readonly status: 'not_assigned' };

export const phoneNumberReclaim =
  (deps: {
    readonly phoneNumberPoolRepository: PhoneNumberPoolRepository;
    readonly auditLogRepository: Pick<AuditLogRepository, 'append'>;
    readonly runtime: RuntimePort;
  }) =>
  async (tenantId: string, actorUserId: string | null): Promise<Result<PhoneNumberReclaimOutcome>> => {
    const releasedAt = deps.runtime.nowIso();
    const released = await deps.phoneNumberPoolRepository.releaseAssignment(
      tenantId,
      releasedAt,
      cooldownUntilOf(releasedAt),
    );
    if (released === null) return success({ status: 'not_assigned' });
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId,
      actorUserId,
      action: 'phone_number.reclaim',
      targetType: 'phone_number_assignment',
      targetId: released.id,
      result: 'success',
    });
    return success({ status: 'reclaimed', assignment: released });
  };
