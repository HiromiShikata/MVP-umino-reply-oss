import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { PhoneNumberRepository } from '../adapter-interface/repository/PhoneNumberRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';

export const phoneLineDelete =
  (deps: {
    readonly phoneLineRepository: PhoneNumberRepository;
    readonly auditLogRepository: Pick<AuditLogRepository, 'append'>;
    readonly runtime: RuntimePort;
  }) =>
  async (actor: AuthenticatedActor, tenantId: string, phoneLineId: string): Promise<Result<null>> => {
    const removal = await deps.phoneLineRepository.removePhoneNumber(tenantId, phoneLineId);
    if (removal === 'not_found') return failure({ code: 'not_found' });
    if (removal === 'already_removed') return success(null);
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId,
      actorUserId: actor.userId,
      action: 'phone_line.delete',
      targetType: 'phone_line',
      targetId: phoneLineId,
      result: 'success',
    });
    return success(null);
  };
