import { callNotificationMessage } from '../../domain/policy/CallNotificationMessage';
import { nextNotificationAttemptAt } from '../../domain/policy/NotificationRetrySchedule';
import type { MailPort } from '../../domain/usecase/adapter-interface/MailPort';
import type { RuntimePort } from '../../domain/usecase/adapter-interface/RuntimePort';
import type { SqlClient } from '../repository/SqlClient';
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
const activeDeliveries = new Set<string>();
const escapeSlack = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const textRun = (text: string) => ({ type: 'TextRun', text });
const utf8Cap = (value: string, bytes: number) => {
  const encoded = new TextEncoder().encode(value);
  return encoded.length <= bytes ? value : new TextDecoder().decode(encoded.slice(0, bytes));
};

const teamsBody = (text: string) => ({
  type: 'message',
  attachments: [
    {
      contentType: 'application/vnd.microsoft.card.adaptive',
      contentUrl: null,
      content: {
        $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
        type: 'AdaptiveCard',
        version: '1.2',
        body: [{ type: 'RichTextBlock', inlines: text.split('\n').map(textRun) }],
      },
    },
  ],
});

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
     ORDER BY d.created_at, d.id`,
    [deps.runtime.nowIso()],
  );
  await Promise.all(
    rows.map(async (row) => {
      if (activeDeliveries.has(row.id)) return;
      activeDeliveries.add(row.id);
      try {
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
            else
              await deps.mail.send({
                kind: 'callNotification',
                to: row.email_address,
                subject: message.subject,
                body: message.text,
              });
          } else if (
            deps.webhookKey === undefined ||
            deps.webhookKey.length < 32 ||
            row.webhook_url_encrypted === null
          ) {
            failure = 'webhook_unreadable';
          } else {
            const url = await decryptWebhookUrl(deps.webhookKey, row.webhook_url_encrypted);
            const text = row.destination_kind === 'slack' ? escapeSlack(message.text) : message.text;
            const body =
              row.destination_kind === 'slack'
                ? { text, mrkdwn: false }
                : row.destination_kind === 'google_chat'
                  ? { text: utf8Cap(text, 32000) }
                  : teamsBody(utf8Cap(text, 28 * 1024));
            const response = await deps.fetch(url, {
              method: 'POST',
              redirect: 'manual',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(body),
              signal: AbortSignal.timeout(10_000),
            });
            if (!response.ok) failure = `http_${response.status}`;
          }
        } catch (error) {
          failure =
            row.destination_kind === 'email'
              ? 'mail_error'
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
      } finally {
        activeDeliveries.delete(row.id);
      }
    }),
  );
};
