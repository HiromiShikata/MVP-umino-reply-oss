import type { Industry } from '../../entity/caller-company/Industry';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { IndustryRepository } from '../adapter-interface/repository/IndustryRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';
export const industryCreate =
  (deps: { industryRepository: IndustryRepository; auditLogRepository: AuditLogRepository; runtime: RuntimePort }) =>
  async (tenantId: string, name: string, actorUserId: string | null): Promise<Result<Industry>> => {
    if (await deps.industryRepository.findByName(tenantId, name))
      return failure({ code: 'conflict', message: '同じ業種名があります。' });
    const industry = { id: deps.runtime.newId(), tenantId, name: name.trim() };
    await deps.industryRepository.save(industry);
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId,
      actorUserId,
      action: 'industry.create',
      targetType: 'industry',
      targetId: industry.id,
      result: 'success',
    });
    return success(industry);
  };
