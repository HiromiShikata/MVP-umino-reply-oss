import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { IndustryRepository } from '../adapter-interface/repository/IndustryRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';
export const industryUpdate =
  (deps: { industryRepository: IndustryRepository; auditLogRepository: AuditLogRepository; runtime: RuntimePort }) =>
  async (
    tenantId: string,
    id: string,
    name: string,
    actorUserId: string | null,
  ): Promise<Result<{ id: string; tenantId: string; name: string }>> => {
    const current = await deps.industryRepository.findById(tenantId, id);
    if (!current) return failure({ code: 'not_found' });
    const duplicate = await deps.industryRepository.findByName(tenantId, name.trim());
    if (duplicate && duplicate.id !== id) return failure({ code: 'conflict', message: '同じ業種名があります。' });
    const next = { ...current, name: name.trim() };
    await deps.industryRepository.save(next);
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId,
      actorUserId,
      action: 'industry.update',
      targetType: 'industry',
      targetId: id,
      result: 'success',
    });
    return success(next);
  };
