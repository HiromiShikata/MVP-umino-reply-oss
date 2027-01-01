export type AuditResult = 'success' | 'failure';

export interface AuditLog {
  readonly id: string;
  readonly tenantId: string | null;
  readonly actorUserId: string | null;
  readonly action: string;
  readonly targetType: string;
  readonly targetId: string | null;
  readonly result: AuditResult;
  readonly occurredAt: string;
}
