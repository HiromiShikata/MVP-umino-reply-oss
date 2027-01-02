import type {
  NotificationDeliveryListRecord,
  NotificationDeliveryRepository,
} from '../../../domain/usecase/adapter-interface/repository/NotificationDeliveryRepository';
import type { SqlClient } from '../SqlClient';

export const d1NotificationDeliveryRepository = (sql: SqlClient): NotificationDeliveryRepository => ({
  async list({ tenantId, limit, offset }) {
    const deliveries = await sql.all<NotificationDeliveryListRecord>(
      'SELECT d.id, d.inquiry_call_id AS inquiryCallId, d.destination_id AS destinationId, n.name AS destinationName, n.kind AS destinationKind, d.state, d.attempt_count AS attemptCount, d.failure, c.started_at AS callStartedAt, d.updated_at AS updatedAt FROM notification_deliveries d JOIN notification_destinations n ON n.id = d.destination_id JOIN inquiry_calls c ON c.id = d.inquiry_call_id WHERE d.tenant_id = ? ORDER BY d.updated_at DESC, d.id DESC LIMIT ? OFFSET ?',
      [tenantId, limit, offset],
    );
    const total = await sql.first<{ count: number }>(
      'SELECT COUNT(*) AS count FROM notification_deliveries WHERE tenant_id = ?',
      [tenantId],
    );
    return { deliveries, total: total?.count ?? 0 };
  },
});
