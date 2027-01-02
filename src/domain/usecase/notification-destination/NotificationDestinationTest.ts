import type { MailPort } from '../adapter-interface/MailPort';
import type {
  NotificationSenderPort,
  NotificationWebhookCryptoPort,
} from '../adapter-interface/NotificationSenderPort';
import type { NotificationDestinationRepository } from '../adapter-interface/repository/NotificationDestinationRepository';
import { notificationDeliveryFailure } from '../notification-delivery/NotificationDeliveryFailure';

export const notificationDestinationTest =
  (deps: {
    repository: NotificationDestinationRepository;
    mail: MailPort | undefined;
    sender: NotificationSenderPort;
    crypto: NotificationWebhookCryptoPort;
    fetch: typeof fetch;
    webhookKey: string | undefined;
  }) =>
  async (input: {
    tenantId: string;
    destinationId: string;
  }): Promise<{ delivered: boolean; failure: string | null }> => {
    const destination = await deps.repository.find(input);
    if (destination === null) return { delivered: false, failure: 'network_error' };
    try {
      if (destination.kind === 'email') {
        if (destination.emailAddress === null || deps.mail === undefined)
          return { delivered: false, failure: 'mail_error' };
        await deps.mail.send({
          kind: 'callNotification',
          to: destination.emailAddress,
          subject: '通知先の試し送り',
          body: '通知先の試し送りです。',
        });
      } else if (deps.webhookKey === undefined || deps.webhookKey.length < 32)
        return { delivered: false, failure: 'webhook_unreadable' };
      else {
        const encrypted = await deps.repository.findSecret({ tenantId: input.tenantId, destinationId: destination.id });
        if (encrypted === null) return { delivered: false, failure: 'webhook_unreadable' };
        const url = await deps.crypto.decrypt(deps.webhookKey, encrypted);
        await deps.sender.send({ url, text: '通知先の試し送り', fetch: deps.fetch });
      }
      return { delivered: true, failure: null };
    } catch (error) {
      return {
        delivered: false,
        failure: notificationDeliveryFailure(error, destination.kind === 'email' ? 'email' : 'webhook'),
      };
    }
  };
