import type { NotificationDestinationKind } from '../../domain/entity/notification-destination/NotificationDestination';
import type { MailPort } from '../../domain/usecase/adapter-interface/MailPort';
import type { NotificationSenderPort } from '../../domain/usecase/adapter-interface/NotificationSenderPort';
import { googleChatNotificationSender } from './GoogleChatNotificationSender';
import { microsoftTeamsNotificationSender } from './MicrosoftTeamsNotificationSender';
import { slackNotificationSender } from './SlackNotificationSender';

export const notificationSender = (kind: Exclude<NotificationDestinationKind, 'email'>): NotificationSenderPort =>
  kind === 'slack'
    ? slackNotificationSender()
    : kind === 'teams'
      ? microsoftTeamsNotificationSender()
      : googleChatNotificationSender();
export const notificationEmailSender = (mail: MailPort) => ({
  send: (to: string, subject: string, text: string) => mail.send({ kind: 'callNotification', to, subject, body: text }),
});
