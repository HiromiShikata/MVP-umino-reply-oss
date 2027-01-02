import type {
  NotificationDestination,
  NotificationDestinationState,
} from '../../../domain/entity/notification-destination/NotificationDestination';
import type { NotificationDestinationRepository } from '../../../domain/usecase/adapter-interface/repository/NotificationDestinationRepository';
import type { SqlClient } from '../SqlClient';

type Row = {
  id: string;
  tenant_id: string;
  kind: NotificationDestination['kind'];
  name: string;
  email_address: string | null;
  webhook_url_tail: string | null;
  state: NotificationDestinationState;
  created_at: string;
};
const entity = (row: Row): NotificationDestination => ({
  id: row.id,
  tenantId: row.tenant_id,
  kind: row.kind,
  name: row.name,
  emailAddress: row.email_address,
  webhookUrlTail: row.webhook_url_tail,
  state: row.state,
  createdAt: row.created_at,
});
const columns = 'id, tenant_id, kind, name, email_address, webhook_url_tail, state, created_at';

export const d1NotificationDestinationRepository = (sql: SqlClient): NotificationDestinationRepository => ({
  async list(tenantId) {
    return (
      await sql.all<Row>(
        `SELECT ${columns} FROM notification_destinations WHERE tenant_id = ? ORDER BY created_at, id`,
        [tenantId],
      )
    ).map(entity);
  },
  async find({ tenantId, destinationId }) {
    const row = await sql.first<Row>(
      `SELECT ${columns} FROM notification_destinations WHERE tenant_id = ? AND id = ?`,
      [tenantId, destinationId],
    );
    return row === null ? null : entity(row);
  },
  async findSecret({ tenantId, destinationId }) {
    const row = await sql.first<{ webhook_url_encrypted: string | null }>(
      'SELECT webhook_url_encrypted FROM notification_destinations WHERE tenant_id = ? AND id = ?',
      [tenantId, destinationId],
    );
    return row?.webhook_url_encrypted ?? null;
  },
  async create({ destination, webhookUrl }) {
    await sql.run(
      'INSERT INTO notification_destinations (id, tenant_id, kind, name, email_address, webhook_url_encrypted, webhook_url_tail, state, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        destination.id,
        destination.tenantId,
        destination.kind,
        destination.name,
        destination.emailAddress,
        webhookUrl,
        destination.webhookUrlTail,
        destination.state,
        destination.createdAt,
      ],
    );
  },
  async updateState({ tenantId, destinationId, state }) {
    await sql.run('UPDATE notification_destinations SET state = ? WHERE tenant_id = ? AND id = ?', [
      state,
      tenantId,
      destinationId,
    ]);
  },
  async stopPending({ tenantId, destinationId, updatedAt }) {
    await sql.run(
      "UPDATE notification_deliveries SET state = 'failed', failure = 'destination_stopped', updated_at = ? WHERE tenant_id = ? AND destination_id = ? AND state = 'pending'",
      [updatedAt, tenantId, destinationId],
    );
  },
});
