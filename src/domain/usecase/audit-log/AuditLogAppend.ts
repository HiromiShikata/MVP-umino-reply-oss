import type { AuditLog, AuditResult } from '../../entity/audit-log/AuditLog';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';

export interface AuditLogAppendInput {
  readonly tenantId: string | null;
  readonly actorUserId: string | null;
  readonly action: string;
  readonly targetType: string;
  readonly targetId: string | null;
  readonly result: AuditResult;
}

export const auditLogAppend =
  (deps: { readonly auditLogRepository: Pick<AuditLogRepository, 'append'>; readonly runtime: RuntimePort }) =>
  async (input: AuditLogAppendInput): Promise<AuditLog> => {
    const log: AuditLog = { id: deps.runtime.newId(), occurredAt: deps.runtime.nowIso(), ...input };
    await deps.auditLogRepository.append(log);
    return log;
  };
