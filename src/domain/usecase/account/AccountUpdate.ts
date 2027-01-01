import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { UserRepository } from '../adapter-interface/repository/UserRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';

export const accountUpdate =
  (deps: {
    readonly userRepository: UserRepository;
    readonly auditLogRepository: AuditLogRepository;
    readonly runtime: RuntimePort;
  }) =>
  async (
    userId: string,
    tenantId: string | null,
    displayName: string,
    email: string,
  ): Promise<Result<{ readonly displayName: string; readonly email: string }>> => {
    const normalizedEmail = email.trim().toLowerCase();
    const holder = await deps.userRepository.findCredentialByEmail(normalizedEmail);
    if (holder !== null && holder.user.id !== userId) {
      return failure({ code: 'conflict', message: 'このメールアドレスは使われています。' });
    }
    await deps.userRepository.updateProfile(userId, displayName, normalizedEmail);
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId,
      actorUserId: userId,
      action: 'account.update',
      targetType: 'user',
      targetId: userId,
      result: 'success',
    });
    return success({ displayName, email: normalizedEmail });
  };
