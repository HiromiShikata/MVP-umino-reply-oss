import { useCallback, useEffect, useState } from 'react';
import type { OrganizationListResponse, WebSettingsDto } from '../../../src/contract/v1/dto';
import { SettingsFrame } from '../settings-tabs';
import { useSettingsResource } from '../settings-tabs/adapter/repository/useSettingsResource';
import { settingsSaveMessage } from '../settings-tabs/domain/SettingsSaveMessage';
import { apiRequest } from '../shared/api/apiClient';
import { ScreenState } from '../shared/presentation/ScreenState';
import { WebSettingsForm } from './adapter/presentation/WebSettingsForm';
import { allowedOriginProblem } from './domain/AllowedOrigin';

export const WebSettingsPage = () => (
  <SettingsFrame active="web" title="Web の設定">
    {(tenantId) => <WebSettingsContainer tenantId={tenantId} />}
  </SettingsFrame>
);

const WebSettingsContainer = ({ tenantId }: { readonly tenantId: string }) => {
  const { load, save, saveSettings, reload } = useSettingsResource<WebSettingsDto>(tenantId, 'web');
  const [organizations, setOrganizations] = useState<OrganizationListResponse['organizations']>([]);
  const [organizationFailure, setOrganizationFailure] = useState<{
    readonly status: number;
    readonly message: string;
  } | null>(null);
  const loadOrganizations = useCallback(() => {
    void apiRequest<OrganizationListResponse>('GET', `/tenants/${tenantId}/organizations`).then((result) => {
      if (result.ok) {
        setOrganizations(result.data.organizations);
        setOrganizationFailure(null);
        return;
      }
      setOrganizationFailure({ status: result.status, message: result.message });
    });
  }, [tenantId]);
  useEffect(() => {
    loadOrganizations();
  }, [loadOrganizations]);
  if (organizationFailure !== null) {
    return (
      <ScreenState
        kind="failure"
        failure={organizationFailure}
        onReload={loadOrganizations}
        onBack={() => window.history.back()}
      />
    );
  }
  if (load.kind === 'failed') {
    return (
      <ScreenState
        kind="failure"
        failure={{ status: load.status ?? 500, message: load.message }}
        onReload={() => void reload()}
        onBack={() => window.history.back()}
      />
    );
  }
  if (load.kind === 'loading') return <ScreenState kind="loading" />;
  return (
    <WebSettingsEditor
      current={load.value}
      saving={save.kind === 'saving'}
      message={settingsSaveMessage(save)}
      onSave={saveSettings}
      organizations={organizations}
    />
  );
};

const WebSettingsEditor = ({
  current,
  saving,
  message,
  onSave,
  organizations,
}: {
  readonly organizations: OrganizationListResponse['organizations'];
  readonly current: WebSettingsDto;
  readonly saving: boolean;
  readonly message: ReturnType<typeof settingsSaveMessage>;
  readonly onSave: (body: WebSettingsDto) => Promise<void>;
}) => {
  const [draft, setDraft] = useState<WebSettingsDto>(current);
  const [addError, setAddError] = useState<string | null>(null);
  return (
    <WebSettingsForm
      draft={draft}
      onDraftChange={setDraft}
      addError={addError}
      onAddOrigin={(origin) => {
        const problem = allowedOriginProblem(origin, draft.allowedOrigins);
        if (problem !== null) {
          setAddError(problem);
          return;
        }
        setAddError(null);
        setDraft({ ...draft, allowedOrigins: [...draft.allowedOrigins, new URL(origin).origin] });
      }}
      organizations={organizations}
      saving={saving}
      message={message}
      onSave={() => void onSave(draft)}
    />
  );
};
