import type { AuditLogListResponse, AuditLogSummary } from '../../../contract/v1/dto';
import { auditLogQuerySchema } from '../../../contract/v1/schemas';
import { auditLogList } from '../../../domain/usecase/audit-log/AuditLogList';
import { d1AuditLogRepository } from '../../repository/d1/D1AuditLogRepository';
import { apiError } from './errorResponse';
import type { HandlerDependencies, HandlerMap } from './handlerSupport';

export const auditLogHandlers = ({ sql }: HandlerDependencies): HandlerMap => {
  const auditLogRepository = d1AuditLogRepository(sql);

  return {
    'auditLog.list': async (c) => {
      const query = auditLogQuerySchema.safeParse({
        limit: c.req.query('limit'),
        offset: c.req.query('offset'),
        from: c.req.query('from'),
        to: c.req.query('to'),
        actorUserId: c.req.query('actorUserId'),
        action: c.req.query('action'),
      });
      if (!query.success) {
        return apiError(c, 'invalid_input');
      }
      const { limit, offset, ...filter } = query.data;
      const logs = await auditLogList({ auditLogRepository })(
        c.req.param('tenantId') ?? '',
        {
          fromDay: filter.from ?? null,
          toDay: filter.to ?? null,
          actorUserId: filter.actorUserId ?? null,
          action: filter.action ?? null,
        },
        limit,
        offset,
      );
      const auditLogs: AuditLogSummary[] = logs.map((log) => ({
        id: log.id,
        occurredAt: log.occurredAt,
        actorUserId: log.actorUserId,
        actorName: log.actorName,
        action: log.action,
        targetType: log.targetType,
        targetId: log.targetId,
        targetName: log.targetName,
        result: log.result,
      }));
      const response: AuditLogListResponse = { auditLogs, limit, offset };
      return c.json(response, 200);
    },
  };
};
