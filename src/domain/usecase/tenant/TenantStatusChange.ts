import type { Tenant } from '../../entity/tenant/Tenant';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { TenantRepository } from '../adapter-interface/repository/TenantRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';

export const tenantStatusChange =
  (deps: {
    readonly tenantRepository: TenantRepository;
    readonly auditLogRepository: AuditLogRepository;
    readonly runtime: RuntimePort;
  }) =>
  async (actorUserId: string, tenantId: string, status: Tenant['status']): Promise<Result<Tenant>> => {
    const tenant = await deps.tenantRepository.findById(tenantId);
    if (tenant === null) {
      return failure({ code: 'not_found' });
    }
    await deps.tenantRepository.updateStatus(tenantId, status);
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId,
      actorUserId,
      action: status === 'suspended' ? 'tenant.suspend' : 'tenant.resume',
      targetType: 'tenant',
      targetId: tenantId,
      result: 'success',
    });
    return success({ ...tenant, status });
  };
