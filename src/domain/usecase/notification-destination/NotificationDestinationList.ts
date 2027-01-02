import type { NotificationDestinationRepository } from '../adapter-interface/repository/NotificationDestinationRepository';
export const notificationDestinationList = (repository: NotificationDestinationRepository) => (tenantId: string) =>
  repository.list(tenantId);
