import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { CallerCompanyRepository } from '../adapter-interface/repository/CallerCompanyRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';
export const callerCompanyDelete =
  (deps: {
    callerCompanyRepository: CallerCompanyRepository;
    auditLogRepository: AuditLogRepository;
    runtime: RuntimePort;
  }) =>
  async (tenantId: string, id: string, actorUserId: string | null = null): Promise<Result<null>> => {
    if (!(await deps.callerCompanyRepository.findById(tenantId, id))) return failure({ code: 'not_found' });
    await deps.callerCompanyRepository.remove(tenantId, id);
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId,
      actorUserId,
      action: 'callerCompany.delete',
      targetType: 'caller_company',
      targetId: id,
      result: 'success',
    });
    return success(null);
  };
