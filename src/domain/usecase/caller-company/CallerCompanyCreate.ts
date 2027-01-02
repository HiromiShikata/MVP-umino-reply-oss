import type { CallerCompany } from '../../entity/caller-company/CallerCompany';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { CallerCompanyRepository } from '../adapter-interface/repository/CallerCompanyRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';
export const callerCompanyCreate =
  (deps: {
    callerCompanyRepository: CallerCompanyRepository;
    auditLogRepository: AuditLogRepository;
    runtime: RuntimePort;
  }) =>
  async (input: Omit<CallerCompany, 'id' | 'updatedAt'>): Promise<Result<CallerCompany>> => {
    if (await deps.callerCompanyRepository.findByName(input.tenantId, input.name))
      return failure({ code: 'conflict', message: '同じ会社名があります。' });
    const company = { ...input, id: deps.runtime.newId(), updatedAt: deps.runtime.nowIso() };
    await deps.callerCompanyRepository.save(company);
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId: company.tenantId,
      actorUserId: null,
      action: 'callerCompany.create',
      targetType: 'callerCompany',
      targetId: company.id,
      result: 'success',
    });
    return success(company);
  };
