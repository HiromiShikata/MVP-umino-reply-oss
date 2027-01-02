import type {
  NotificationDestination,
  NotificationDestinationKind,
} from '../../entity/notification-destination/NotificationDestination';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { NotificationDestinationRepository } from '../adapter-interface/repository/NotificationDestinationRepository';

export const notificationDestinationCreate =
  (deps: { repository: NotificationDestinationRepository; runtime: RuntimePort }) =>
  async (input: {
    tenantId: string;
    kind: NotificationDestinationKind;
    name: string;
    emailAddress: string | null;
    encryptedWebhookUrl: string | null;
    webhookUrlTail: string | null;
  }): Promise<NotificationDestination> => {
    const destination: NotificationDestination = {
      id: deps.runtime.newId(),
      tenantId: input.tenantId,
      kind: input.kind,
      name: input.name,
      emailAddress: input.emailAddress,
      webhookUrlTail: input.webhookUrlTail,
      state: 'active',
      createdAt: deps.runtime.nowIso(),
    };
    await deps.repository.create({ destination, webhookUrl: input.encryptedWebhookUrl });
    return destination;
  };
