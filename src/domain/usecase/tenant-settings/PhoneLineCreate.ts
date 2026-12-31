import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { PhoneNumberRepository } from '../adapter-interface/repository/PhoneNumberRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';

export const phoneLineCreate =
  (deps: {
    readonly phoneLineRepository: PhoneNumberRepository;
    readonly auditLogRepository: Pick<AuditLogRepository, 'append'>;
    readonly runtime: RuntimePort;
  }) =>
  async (
    actor: AuthenticatedActor,
    tenantId: string,
    phoneNumber: string,
  ): Promise<Result<import('../../entity/phone-line/PhoneLine').PhoneLine>> => {
    const existing = await deps.phoneLineRepository.findByPhoneNumber(phoneNumber);
    if (existing !== null) {
      if (existing.tenantId !== tenantId)
        return failure({ code: 'conflict', message: '電話番号は既に登録されています。' });
      return success(existing);
    }
    const line = await deps.phoneLineRepository.registerPhoneNumber(tenantId, phoneNumber, deps.runtime.newId());
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId,
      actorUserId: actor.userId,
      action: 'phone_line.create',
      targetType: 'phone_line',
      targetId: line.id,
      result: 'success',
    });
    return success(line);
  };
