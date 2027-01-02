import { useState } from 'react';
import { SettingsFrame } from '../settings-tabs';
import { apiRequest } from '../shared/api/apiClient';
import { ScreenState } from '../shared/presentation/ScreenState';
import { NotificationSettingsView } from './adapter/presentation/NotificationSettingsView';
import { useNotificationSettings } from './adapter/repository/useNotificationSettings';

type TestResult = Parameters<typeof NotificationSettingsView>[0]['testResult'];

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
  const [testResult, setTestResult] = useState<TestResult>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const request = async (method: 'POST' | 'PUT', path: string, body: unknown) => {
    setErrorMessage(null);
    const result = await apiRequest(method, path, body);
    if (!result.ok) {
      setErrorMessage(result.message);
      return;
    }
    await reload();
  };
  const test = async (destinationId: string) => {
    setErrorMessage(null);
    const result = await apiRequest<{ delivered: boolean; failure: string | null }>(
      'POST',
      `/tenants/${data.tenantId}/notification-destinations/${destinationId}/test`,
      {},
    );
    if (!result.ok) {
      setErrorMessage(result.message);
      return;
    }
    setTestResult({ destinationId, ...result.data });
    await reload();
  };
  return (
    <NotificationSettingsView
      destinations={data.destinations}
      deliveries={data.deliveries}
      webhookRegistrationAvailable={data.webhookRegistrationAvailable}
      errorMessage={errorMessage}
      testResult={testResult}
      onCreate={(input) => void request('POST', `/tenants/${data.tenantId}/notification-destinations`, input)}
      onTest={(id) => void test(id)}
      onStateChange={(id, state) =>
        void request('PUT', `/tenants/${data.tenantId}/notification-destinations/${id}/state`, { state })
      }
    />
  );
};
