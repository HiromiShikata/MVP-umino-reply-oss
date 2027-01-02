import { callNotificationMessage } from '../../domain/policy/CallNotificationMessage';
import { nextNotificationAttemptAt } from '../../domain/policy/NotificationRetrySchedule';
import type { MailPort } from '../../domain/usecase/adapter-interface/MailPort';
import type { RuntimePort } from '../../domain/usecase/adapter-interface/RuntimePort';
import type { SqlClient } from '../repository/SqlClient';
import { notificationEmailSender, notificationSender } from './notificationSender';
import { decryptWebhookUrl } from './notificationWebhookCrypto';

type DeliveryRow = {
  id: string;
  tenant_id: string;
  inquiry_call_id: string;
  destination_id: string;
  attempt_count: number;
  destination_kind: 'email' | 'slack' | 'teams' | 'google_chat';
  destination_name: string;
  email_address: string | null;
  webhook_url_encrypted: string | null;
  state: 'active' | 'stopped';
  purpose: string | null;
  company_name: string | null;
  person_name: string | null;
  callback_phone_number: string | null;
  caller_phone_number: string | null;
  started_at: string;
};
export const deliverDueNotifications = async (deps: {
  sql: SqlClient;
  runtime: RuntimePort;
  mail: MailPort;
  fetch: typeof fetch;
  webhookKey: string | undefined;
  publicBaseUrl: string;
}): Promise<void> => {
  const rows = await deps.sql.all<DeliveryRow>(
    `SELECT d.id, d.tenant_id, d.inquiry_call_id, d.destination_id, d.attempt_count, n.kind AS destination_kind, n.name AS destination_name,
            n.email_address, n.webhook_url_encrypted, n.state, r.purpose, r.company_name, r.person_name, r.callback_phone_number,
            c.caller_phone_number, c.started_at
     FROM notification_deliveries d JOIN notification_destinations n ON n.id = d.destination_id
     JOIN inquiry_calls c ON c.id = d.inquiry_call_id LEFT JOIN inquiry_call_receptions r ON r.inquiry_call_id = c.id
     WHERE d.state = 'pending' AND n.state IN ('active', 'stopped') AND (d.next_attempt_at IS NULL OR d.next_attempt_at <= ?)
     ORDER BY d.created_at, d.id LIMIT 100`,
    [deps.runtime.nowIso()],
  );
  await Promise.all(
    rows.map(async (row) => {
      const lease = new Date(Date.parse(deps.runtime.nowIso()) + 5 * 60 * 1000).toISOString();
      const claimed = await deps.sql.all<{ id: string }>(
        "UPDATE notification_deliveries SET next_attempt_at = ? WHERE id = ? AND state = 'pending' AND (next_attempt_at IS NULL OR next_attempt_at <= ?) RETURNING id",
        [lease, row.id, deps.runtime.nowIso()],
      );
      if (claimed.length === 0) return;
      {
        if (row.state === 'stopped') {
          await deps.sql.run(
            "UPDATE notification_deliveries SET state = 'failed', failure = 'destination_stopped', updated_at = ? WHERE id = ? AND state = 'pending'",
            [deps.runtime.nowIso(), row.id],
          );
          return;
        }
        const message = callNotificationMessage({
          purpose: row.purpose,
          companyName: row.company_name,
          personName: row.person_name,
          callbackPhoneNumber: row.callback_phone_number,
          callerPhoneNumber: row.caller_phone_number,
          startedAt: row.started_at,
          callUrl: `${deps.publicBaseUrl}/calls/${row.inquiry_call_id}`,
        });
        let failure: string | null = null;
        try {
          if (row.destination_kind === 'email') {
            if (row.email_address === null) failure = 'mail_error';
            else await notificationEmailSender(deps.mail).send(row.email_address, message.subject, message.text);
          } else if (
            deps.webhookKey === undefined ||
            deps.webhookKey.length < 32 ||
            row.webhook_url_encrypted === null
          ) {
            failure = 'webhook_unreadable';
          } else {
            const url = await decryptWebhookUrl(deps.webhookKey, row.webhook_url_encrypted);
            await notificationSender(row.destination_kind).send({ url, text: message.text, fetch: deps.fetch });
          }
        } catch (error) {
          failure =
            row.destination_kind === 'email'
              ? 'mail_error'
              : error instanceof Error && error.message.startsWith('http_')
                ? error.message
                : error instanceof DOMException && error.name === 'OperationError'
                  ? 'webhook_unreadable'
                  : 'network_error';
        }
        const attemptCount = row.attempt_count + 1;
        if (failure === null)
          await deps.sql.run(
            "UPDATE notification_deliveries SET state = 'delivered', attempt_count = ?, next_attempt_at = NULL, failure = NULL, updated_at = ? WHERE id = ? AND state = 'pending'",
            [attemptCount, deps.runtime.nowIso(), row.id],
          );
        else
          await deps.sql.run(
            "UPDATE notification_deliveries SET state = ?, attempt_count = ?, next_attempt_at = ?, failure = ?, updated_at = ? WHERE id = ? AND state = 'pending'",
            [
              attemptCount >= 6 ? 'failed' : 'pending',
              attemptCount,
              nextNotificationAttemptAt(attemptCount, deps.runtime.nowIso()),
              failure,
              deps.runtime.nowIso(),
              row.id,
            ],
          );
      }
    }),
  );
};
