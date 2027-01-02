import type { NotificationDestinationKind } from '../../domain/entity/notification-destination/NotificationDestination';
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
