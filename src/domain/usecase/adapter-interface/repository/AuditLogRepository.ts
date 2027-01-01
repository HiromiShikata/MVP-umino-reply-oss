import type { AuditLog } from '../../../entity/audit-log/AuditLog';
export interface AuditLogFilter {
  readonly occurredFrom: string | null;
  readonly occurredBefore: string | null;
  readonly actorUserId: string | null;
  readonly action: string | null;
}
export interface AuditLogWithActor extends AuditLog {
  readonly actorName: string | null;
  readonly targetName: string | null;
}

export interface AuditLogRepository {
  append(log: AuditLog): Promise<void>;
  listByTenant(tenantId: string, filter: AuditLogFilter, limit: number, offset: number): Promise<AuditLogWithActor[]>;
}
