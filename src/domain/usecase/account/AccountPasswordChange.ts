import type { PasswordHasherPort } from '../adapter-interface/PasswordHasherPort';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { SessionRepository } from '../adapter-interface/repository/SessionRepository';
import type { UserRepository } from '../adapter-interface/repository/UserRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';

export const MINIMUM_PASSWORD_LENGTH = 12;

export const accountPasswordChange =
  (deps: {
    readonly userRepository: UserRepository;
    readonly sessionRepository: SessionRepository;
    readonly passwordHasher: PasswordHasherPort;
    readonly auditLogRepository: AuditLogRepository;
    readonly runtime: RuntimePort;
  }) =>
  async (
    userId: string,
    tenantId: string | null,
    email: string,
    keptSessionTokenHash: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<Result<{ readonly changed: true }>> => {
    if (newPassword.length < MINIMUM_PASSWORD_LENGTH) {
      return failure({
        code: 'invalid_input',
        message: `パスワードは ${MINIMUM_PASSWORD_LENGTH} 文字以上にしてください。`,
      });
    }
    const credential = await deps.userRepository.findCredentialByEmail(email);
    if (credential === null || credential.user.id !== userId) {
      return failure({ code: 'not_found' });
    }
    const matches = await deps.passwordHasher.verify(currentPassword, credential.passwordHash);
    const audit = auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime });
    if (!matches) {
      await audit({
        tenantId,
        actorUserId: userId,
        action: 'account.password.change',
        targetType: 'user',
        targetId: userId,
        result: 'failure',
      });
      return failure({ code: 'invalid_credentials' });
    }
    await deps.userRepository.updatePasswordHash(userId, await deps.passwordHasher.hash(newPassword));
    await deps.sessionRepository.deleteOthersByUserId(userId, keptSessionTokenHash);
    await audit({
      tenantId,
      actorUserId: userId,
      action: 'account.password.change',
      targetType: 'user',
      targetId: userId,
      result: 'success',
    });
    return success({ changed: true });
  };
