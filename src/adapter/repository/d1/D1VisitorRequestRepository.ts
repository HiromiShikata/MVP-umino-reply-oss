import type { VisitorRequest } from '../../../domain/entity/visitor-request/VisitorRequest';
import type { VisitorRequestRepository } from '../../../domain/usecase/adapter-interface/repository/VisitorRequestRepository';
import type { SqlClient } from '../SqlClient';

export const d1VisitorRequestRepository = (sql: SqlClient): VisitorRequestRepository => ({
  async insertWithinLimit(request: VisitorRequest, windowStartIso: string, limitPerMinute: number) {
    const inserted = await sql.first<{ id: string }>(
      `INSERT INTO visitor_requests (id, source_key, requested_at)
       SELECT ?, ?, ?
       WHERE (SELECT COUNT(*) FROM visitor_requests WHERE source_key = ? AND requested_at >= ?) < ?
       RETURNING id`,
      [request.id, request.sourceKey, request.requestedAt, request.sourceKey, windowStartIso, limitPerMinute],
    );
    return inserted !== null;
  },
  async deleteBefore(beforeIso) {
    await sql.run('DELETE FROM visitor_requests WHERE requested_at < ?', [beforeIso]);
  },
});
