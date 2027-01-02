import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { IndustryRepository } from '../adapter-interface/repository/IndustryRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';
export const industryDelete =
  (deps: { industryRepository: IndustryRepository; auditLogRepository: AuditLogRepository; runtime: RuntimePort }) =>
  async (tenantId: string, id: string, actorUserId: string | null = null): Promise<Result<null>> => {
    if (!(await deps.industryRepository.findById(tenantId, id))) return failure({ code: 'not_found' });
    await deps.industryRepository.remove(tenantId, id);
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId,
      actorUserId,
      action: 'industry.delete',
      targetType: 'industry',
      targetId: id,
      result: 'success',
    });
    return success(null);
  };
