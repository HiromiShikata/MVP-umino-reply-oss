import { SettingsFrame } from '../settings-tabs';
import { apiRequest } from '../shared/api/apiClient';
import { ScreenState } from '../shared/presentation/ScreenState';
import { NotificationSettingsView } from './adapter/presentation/NotificationSettingsView';
import { useNotificationSettings } from './adapter/repository/useNotificationSettings';

export const NotificationSettingsPage = () => {
  const { state, reload } = useNotificationSettings();
  return (
    <SettingsFrame active="notifications" title="通知先の設定">
      {() =>
        state.kind === 'loading' ? (
          <ScreenState kind="loading" />
        ) : state.kind === 'failed' ? (
          <ScreenState
            kind="failure"
            failure={{ status: state.status ?? 500, message: state.message }}
            onReload={() => void reload()}
            onBack={() => window.history.back()}
          />
        ) : (
          <NotificationSettingsContainer data={state.value} reload={reload} />
        )
      }
    </SettingsFrame>
  );
};

const NotificationSettingsContainer = ({
  data,
  reload,
}: {
  data: {
    tenantId: string;
    destinations: Parameters<typeof NotificationSettingsView>[0]['destinations'];
    deliveries: Parameters<typeof NotificationSettingsView>[0]['deliveries'];
    webhookRegistrationAvailable: boolean;
  };
  reload: () => Promise<void>;
}) => {
  const request = async (method: 'POST' | 'PUT', path: string, body: unknown) => {
    await apiRequest(method, path, body);
    await reload();
  };
  return (
    <NotificationSettingsView
      destinations={data.destinations}
      deliveries={data.deliveries}
      webhookRegistrationAvailable={data.webhookRegistrationAvailable}
      errorMessage={null}
      onCreate={(input) => void request('POST', `/tenants/${data.tenantId}/notification-destinations`, input)}
      onTest={(id) => void request('POST', `/tenants/${data.tenantId}/notification-destinations/${id}/test`, {})}
      onStateChange={(id, state) =>
        void request('PUT', `/tenants/${data.tenantId}/notification-destinations/${id}/state`, { state })
      }
    />
  );
};
