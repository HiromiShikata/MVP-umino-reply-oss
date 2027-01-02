import type { NotificationDestinationState } from '../../entity/notification-destination/NotificationDestination';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { NotificationDestinationRepository } from '../adapter-interface/repository/NotificationDestinationRepository';
export const notificationDestinationStateUpdate =
  (deps: { repository: NotificationDestinationRepository; runtime: RuntimePort }) =>
  async (input: { tenantId: string; destinationId: string; state: NotificationDestinationState }) => {
    await deps.repository.updateState({ ...input, updatedAt: deps.runtime.nowIso() });
    if (input.state === 'stopped') await deps.repository.stopPending({ ...input, updatedAt: deps.runtime.nowIso() });
  };
