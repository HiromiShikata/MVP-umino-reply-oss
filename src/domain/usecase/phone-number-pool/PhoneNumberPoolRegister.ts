import type { PhoneNumberPoolEntry } from '../../entity/phone-number-pool/PhoneNumberPool';
import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { PhoneNumberPoolRepository } from '../adapter-interface/repository/PhoneNumberPoolRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';

export interface PhoneNumberPoolRegisterInput {
  readonly phoneNumber: string;
  readonly providerNumberId: string;
  readonly assignableFrom: string;
}

export const phoneNumberPoolRegister =
  (deps: {
    readonly phoneNumberPoolRepository: PhoneNumberPoolRepository;
    readonly auditLogRepository: Pick<AuditLogRepository, 'append'>;
    readonly runtime: RuntimePort;
  }) =>
  async (actor: AuthenticatedActor, input: PhoneNumberPoolRegisterInput): Promise<Result<PhoneNumberPoolEntry>> => {
    if (actor.roleKind !== 'superAdmin') return failure({ code: 'forbidden' });
    if (!/^\+[1-9]\d{6,14}$/.test(input.phoneNumber)) {
      return failure({ code: 'invalid_input', message: '電話番号は E.164 形式で入力してください。' });
    }
    if (input.providerNumberId.trim() === '') {
      return failure({ code: 'invalid_input', message: '提供元の番号 ID を入力してください。' });
    }
    if (Number.isNaN(Date.parse(input.assignableFrom))) {
      return failure({ code: 'invalid_input', message: '割り当て可能になる時刻を入力してください。' });
    }
    const existing = await deps.phoneNumberPoolRepository.findPoolNumber(input.phoneNumber);
    if (existing !== null) return failure({ code: 'conflict', message: 'この電話番号は既に登録されています。' });
    const entry: PhoneNumberPoolEntry = {
      id: deps.runtime.newId(),
      phoneNumber: input.phoneNumber,
      providerNumberId: input.providerNumberId,
      assignableFrom: new Date(input.assignableFrom).toISOString(),
    };
    await deps.phoneNumberPoolRepository.registerPoolNumber(entry, deps.runtime.nowIso());
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId: null,
      actorUserId: actor.userId,
      action: 'phone_number_pool.register',
      targetType: 'phone_number_pool',
      targetId: entry.id,
      result: 'success',
    });
    return success(entry);
  };
