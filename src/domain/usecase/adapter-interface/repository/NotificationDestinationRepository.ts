import type {
  NotificationDestination,
  NotificationDestinationState,
} from '../../../entity/notification-destination/NotificationDestination';

export interface NotificationDestinationRepository {
  list(tenantId: string): Promise<NotificationDestination[]>;
  find(input: { tenantId: string; destinationId: string }): Promise<NotificationDestination | null>;
  findSecret(input: { tenantId: string; destinationId: string }): Promise<string | null>;
  create(input: { destination: NotificationDestination; webhookUrl: string | null }): Promise<void>;
  updateState(input: {
    tenantId: string;
    destinationId: string;
    state: NotificationDestinationState;
    updatedAt: string;
  }): Promise<void>;
  stopPending(input: { tenantId: string; destinationId: string; updatedAt: string }): Promise<void>;
}
