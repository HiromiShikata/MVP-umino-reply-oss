import { japanDayEndExclusive, japanDayStart } from '../../entity/calendar/JapanDay';
import type { AuditLogRepository, AuditLogWithActor } from '../adapter-interface/repository/AuditLogRepository';

export interface AuditLogDayFilter {
  readonly fromDay: string | null;
  readonly toDay: string | null;
  readonly actorUserId: string | null;
  readonly action: string | null;
}

export const auditLogList =
  (deps: { auditLogRepository: AuditLogRepository }) =>
  (tenantId: string, filter: AuditLogDayFilter, limit: number, offset: number): Promise<AuditLogWithActor[]> =>
    deps.auditLogRepository.listByTenant(
      tenantId,
      {
        occurredFrom: filter.fromDay === null ? null : japanDayStart(filter.fromDay),
        occurredBefore: filter.toDay === null ? null : japanDayEndExclusive(filter.toDay),
        actorUserId: filter.actorUserId,
        action: filter.action,
      },
      limit,
      offset,
    );
