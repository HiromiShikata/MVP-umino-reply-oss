import type { CallerCompany } from '../../entity/caller-company/CallerCompany';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { CallerCompanyRepository } from '../adapter-interface/repository/CallerCompanyRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';
export const callerCompanyUpdate =
  (deps: {
    callerCompanyRepository: CallerCompanyRepository;
    auditLogRepository: AuditLogRepository;
    runtime: RuntimePort;
  }) =>
  async (input: CallerCompany): Promise<Result<CallerCompany>> => {
    const current = await deps.callerCompanyRepository.findById(input.tenantId, input.id);
    if (!current) return failure({ code: 'not_found' });
    const company = { ...input, updatedAt: deps.runtime.nowIso() };
    await deps.callerCompanyRepository.save(company);
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId: company.tenantId,
      actorUserId: null,
      action: 'callerCompany.update',
      targetType: 'callerCompany',
      targetId: company.id,
      result: 'success',
    });
    return success(company);
  };
