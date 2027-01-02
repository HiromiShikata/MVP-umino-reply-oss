import { useCallback, useEffect, useState } from 'react';
import { SettingsFrame } from '../settings-tabs';
import { apiRequest } from '../shared/api/apiClient';
import { ScreenState } from '../shared/presentation/ScreenState';
import {
  type NotificationDeliveryDto,
  type NotificationDestinationDto,
  NotificationSettingsView,
} from './adapter/presentation/NotificationSettingsView';

export const NotificationSettingsPage = () => (
  <SettingsFrame active="notifications" title="通知先の設定">
    <NotificationSettingsContainer />
  </SettingsFrame>
);
const NotificationSettingsContainer = () => {
  const [tenantId, setTenantId] = useState('');
  const [destinations, setDestinations] = useState<NotificationDestinationDto[]>([]);
  const [deliveries, setDeliveries] = useState<NotificationDeliveryDto[]>([]);
  const [available, setAvailable] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    const session = await apiRequest<{ user: { tenantId: string | null } }>('GET', '/session');
    if (!session.ok || session.data.user.tenantId === null) return;
    setTenantId(session.data.user.tenantId);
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
    if (destination.ok) {
      setDestinations(destination.data.destinations);
      setAvailable(destination.data.webhookRegistrationAvailable);
    }
    if (delivery.ok) setDeliveries(delivery.data.deliveries);
    setLoading(false);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  if (loading) return <ScreenState kind="loading" />;
  const request = async (method: 'POST' | 'PUT', path: string, body: unknown) => {
    const result = await apiRequest(method, path, body);
    if (!result.ok) {
      setErrorMessage(result.message);
      return;
    }
    setErrorMessage(null);
    await load();
  };
  return (
    <NotificationSettingsView
      destinations={destinations}
      deliveries={deliveries}
      webhookRegistrationAvailable={available}
      errorMessage={errorMessage}
      onCreate={(input) => void request('POST', `/tenants/${tenantId}/notification-destinations`, input)}
      onTest={(id) => void request('POST', `/tenants/${tenantId}/notification-destinations/${id}/test`, {})}
      onStateChange={(id, state) =>
        void request('PUT', `/tenants/${tenantId}/notification-destinations/${id}/state`, { state })
      }
    />
  );
};
