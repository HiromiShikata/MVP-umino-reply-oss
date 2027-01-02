import { callNotificationMessage } from '../../policy/CallNotificationMessage';
import { nextNotificationAttemptAt } from '../../policy/NotificationRetrySchedule';
import type { MailPort } from '../adapter-interface/MailPort';
import type {
  NotificationSenderPort,
  NotificationWebhookCryptoPort,
} from '../adapter-interface/NotificationSenderPort';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { NotificationDeliveryRepository } from '../adapter-interface/repository/NotificationDeliveryRepository';
import { notificationDeliveryFailure } from './NotificationDeliveryFailure';

type WebhookKind = 'slack' | 'teams' | 'google_chat';
export const notificationDeliveryDispatch =
  (deps: {
    repository: NotificationDeliveryRepository;
    runtime: RuntimePort;
    mail: MailPort;
    fetch: typeof fetch;
    webhookKey: string | undefined;
    publicBaseUrl: string;
    senders: Record<WebhookKind, NotificationSenderPort>;
    crypto: NotificationWebhookCryptoPort;
  }) =>
  async (): Promise<void> => {
    const rows = await deps.repository.listDue(deps.runtime.nowIso());
    const settled = await Promise.allSettled(
      rows.map(async (row) => {
        const now = deps.runtime.nowIso();
        const claimed = await deps.repository.claim({
          id: row.id,
          nowIso: now,
          leaseUntil: new Date(Date.parse(now) + 5 * 60 * 1000).toISOString(),
        });
        if (!claimed) return;
        if (row.destinationState === 'stopped') {
          await deps.repository.markStopped({ id: row.id, updatedAt: deps.runtime.nowIso() });
          return;
        }
        const message = callNotificationMessage({
          purpose: row.purpose,
          companyName: row.companyName,
          personName: row.personName,
          callbackPhoneNumber: row.callbackPhoneNumber,
          callerPhoneNumber: row.callerPhoneNumber,
          startedAt: row.startedAt,
          callUrl: `${deps.publicBaseUrl}/calls/${row.inquiryCallId}`,
        });
        let failure: string | null = null;
        try {
          if (row.destinationKind === 'email') {
            if (row.emailAddress === null) failure = 'mail_error';
            else
              await deps.mail.send({
                kind: 'callNotification',
                to: row.emailAddress,
                subject: message.subject,
                body: message.text,
              });
          } else if (deps.webhookKey === undefined || deps.webhookKey.length < 32 || row.webhookUrlEncrypted === null) {
            failure = 'webhook_unreadable';
          } else {
            const url = await deps.crypto.decrypt(deps.webhookKey, row.webhookUrlEncrypted);
            await deps.senders[row.destinationKind].send({ url, text: message.text, fetch: deps.fetch });
          }
        } catch (error) {
          failure = notificationDeliveryFailure(error, row.destinationKind === 'email' ? 'email' : 'webhook');
        }
        const attemptCount = row.attemptCount + 1;
        if (failure === null)
          await deps.repository.markDelivered({ id: row.id, attemptCount, updatedAt: deps.runtime.nowIso() });
        else
          await deps.repository.markAttemptFailed({
            id: row.id,
            attemptCount,
            nextAttemptAt: nextNotificationAttemptAt(attemptCount, deps.runtime.nowIso()),
            failure,
            updatedAt: deps.runtime.nowIso(),
          });
      }),
    );
    const errors = settled.flatMap((result) => (result.status === 'rejected' ? [result.reason] : []));
    if (errors.length > 0) {
      throw new AggregateError(
        errors,
        `Notification delivery dispatch failed: ${errors
          .map((error) => (error instanceof Error ? error.message : String(error)))
          .join('; ')}`,
      );
    }
  };
