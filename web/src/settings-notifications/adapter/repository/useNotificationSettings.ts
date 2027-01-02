import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../../shared/api/apiClient';
import type { LoadState } from '../../../shared/api/loadState';
import type { NotificationDeliveryDto, NotificationDestinationDto } from '../../domain/NotificationSettings';

type Data = {
  destinations: NotificationDestinationDto[];
  deliveries: NotificationDeliveryDto[];
  webhookRegistrationAvailable: boolean;
  tenantId: string;
};
export const useNotificationSettings = () => {
  const [state, setState] = useState<LoadState<Data>>({ kind: 'loading' });
  const load = useCallback(async () => {
    setState((current) => (current.kind === 'loaded' ? current : { kind: 'loading' }));
    const session = await apiRequest<{ user: { tenantId: string | null } }>('GET', '/session');
    if (!session.ok) {
      setState({ kind: 'failed', message: session.message, status: session.status });
      return;
    }
    if (session.data.user.tenantId === null) {
      setState({ kind: 'failed', message: 'テナントがありません。' });
      return;
    }
    const [destination, delivery] = await Promise.all([
      apiRequest<{ destinations: NotificationDestinationDto[]; webhookRegistrationAvailable: boolean }>(
        'GET',
        `/tenants/${session.data.user.tenantId}/notification-destinations`,
      ),
      apiRequest<{ deliveries: NotificationDeliveryDto[] }>(
        'GET',
        `/tenants/${session.data.user.tenantId}/notification-deliveries?limit=50&offset=0`,
      ),
    ]);
    if (!destination.ok) {
      setState({ kind: 'failed', message: destination.message, status: destination.status });
      return;
    }
    if (!delivery.ok) {
      setState({ kind: 'failed', message: delivery.message, status: delivery.status });
      return;
    }
    setState({
      kind: 'loaded',
      value: {
        tenantId: session.data.user.tenantId,
        destinations: destination.data.destinations,
        webhookRegistrationAvailable: destination.data.webhookRegistrationAvailable,
        deliveries: delivery.data.deliveries,
      },
    });
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { state, reload: load };
};
