import type { MailPort } from '../../domain/usecase/adapter-interface/MailPort';
import type { RuntimePort } from '../../domain/usecase/adapter-interface/RuntimePort';
import { notificationDeliveryDispatch } from '../../domain/usecase/notification-delivery/NotificationDeliveryDispatch';
import { d1NotificationDeliveryRepository } from '../repository/d1/D1NotificationDeliveryRepository';
import { notificationSender } from './notificationSender';
import { decryptWebhookUrl } from './notificationWebhookCrypto';

export const deliverDueNotifications = async (deps: {
  sql: import('../repository/SqlClient').SqlClient;
  runtime: RuntimePort;
  mail: MailPort;
  fetch: typeof fetch;
  webhookKey: string | undefined;
  publicBaseUrl: string;
}): Promise<void> =>
  notificationDeliveryDispatch({
    repository: d1NotificationDeliveryRepository(deps.sql),
    runtime: deps.runtime,
    mail: deps.mail,
    fetch: deps.fetch,
    webhookKey: deps.webhookKey,
    publicBaseUrl: deps.publicBaseUrl,
    senders: {
      slack: notificationSender('slack'),
      teams: notificationSender('teams'),
      google_chat: notificationSender('google_chat'),
    },
    crypto: { decrypt: decryptWebhookUrl },
  })();
