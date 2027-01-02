import type { NotificationDeliveryRepository } from '../adapter-interface/repository/NotificationDeliveryRepository';
export const notificationDeliveryList =
  (repository: NotificationDeliveryRepository) => (input: { tenantId: string; limit: number; offset: number }) =>
    repository.list(input);
