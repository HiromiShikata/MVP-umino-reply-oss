import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { SessionRepository } from '../adapter-interface/repository/SessionRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';

export const sessionDelete =
  (deps: {
    readonly sessionRepository: SessionRepository;
    readonly auditLogRepository: AuditLogRepository;
    readonly runtime: RuntimePort;
  }) =>
  async (token: string, actorUserId: string, tenantId: string | null): Promise<void> => {
    await deps.sessionRepository.deleteByTokenHash(await deps.runtime.hashSecret(token));
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId,
      actorUserId,
      action: 'session.delete',
      targetType: 'user',
      targetId: actorUserId,
      result: 'success',
    });
  };
