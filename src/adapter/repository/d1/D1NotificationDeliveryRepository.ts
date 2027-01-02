import type {
  NotificationDeliveryDueRecord,
  NotificationDeliveryListRecord,
  NotificationDeliveryRepository,
} from '../../../domain/usecase/adapter-interface/repository/NotificationDeliveryRepository';
import type { SqlClient } from '../SqlClient';

export const d1NotificationDeliveryRepository = (sql: SqlClient): NotificationDeliveryRepository => ({
  async listDue(nowIso) {
    return sql.all<NotificationDeliveryDueRecord>(
      `SELECT d.id, d.inquiry_call_id AS inquiryCallId, d.attempt_count AS attemptCount, n.kind AS destinationKind,
              n.email_address AS emailAddress, n.webhook_url_encrypted AS webhookUrlEncrypted, n.state AS destinationState,
              r.purpose, r.company_name AS companyName, r.person_name AS personName,
              r.callback_phone_number AS callbackPhoneNumber, c.caller_phone_number AS callerPhoneNumber, c.started_at AS startedAt
       FROM notification_deliveries d JOIN notification_destinations n ON n.id = d.destination_id
       JOIN inquiry_calls c ON c.id = d.inquiry_call_id LEFT JOIN inquiry_call_receptions r ON r.inquiry_call_id = c.id
       WHERE d.state = 'pending' AND (n.state IN ('active', 'stopped'))
         AND (d.next_attempt_at IS NULL OR d.next_attempt_at <= ?) ORDER BY d.created_at, d.id LIMIT 100`,
      [nowIso],
    );
  },
  async claim({ id, nowIso, leaseUntil }) {
    const claimed = await sql.all<{ id: string }>(
      "UPDATE notification_deliveries SET next_attempt_at = ? WHERE id = ? AND state = 'pending' AND (next_attempt_at IS NULL OR next_attempt_at <= ?) RETURNING id",
      [leaseUntil, id, nowIso],
    );
    return claimed.length > 0;
  },
  async markDelivered({ id, attemptCount, updatedAt }) {
    await sql.run(
      "UPDATE notification_deliveries SET state = 'delivered', attempt_count = ?, next_attempt_at = NULL, failure = NULL, updated_at = ? WHERE id = ? AND state = 'pending'",
      [attemptCount, updatedAt, id],
    );
  },
  async markAttemptFailed({ id, attemptCount, nextAttemptAt, failure, updatedAt }) {
    await sql.run(
      "UPDATE notification_deliveries SET state = ?, attempt_count = ?, next_attempt_at = ?, failure = ?, updated_at = ? WHERE id = ? AND state = 'pending'",
      [attemptCount >= 6 ? 'failed' : 'pending', attemptCount, nextAttemptAt, failure, updatedAt, id],
    );
  },
  async markStopped({ id, updatedAt }) {
    await sql.run(
      "UPDATE notification_deliveries SET state = 'failed', failure = 'destination_stopped', updated_at = ? WHERE id = ? AND state = 'pending'",
      [updatedAt, id],
    );
  },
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
