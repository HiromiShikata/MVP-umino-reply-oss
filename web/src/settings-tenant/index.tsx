import { useState } from 'react';
import type { TenantSettingsDto, TenantSettingsUpdateRequest } from '../../../src/contract/v1/dto';
import { SettingsFrame } from '../settings-tabs';
import { useSettingsResource } from '../settings-tabs/adapter/repository/useSettingsResource';
import { settingsSaveMessage } from '../settings-tabs/domain/SettingsSaveMessage';
import { ScreenState } from '../shared/presentation/ScreenState';
import { TenantSettingsForm } from './adapter/presentation/TenantSettingsForm';

export const TenantSettingsPage = () => (
  <SettingsFrame active="tenant" title="設定">
    {(tenantId) => <TenantSettingsContainer tenantId={tenantId} />}
  </SettingsFrame>
);

const TenantSettingsContainer = ({ tenantId }: { readonly tenantId: string }) => {
  const { load, save, saveSettings, reload } = useSettingsResource<TenantSettingsDto>(tenantId, 'tenant');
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
    <TenantSettingsEditor
      key="loaded"
      current={load.value}
      saving={save.kind === 'saving'}
      message={settingsSaveMessage(save)}
      onSave={saveSettings}
    />
  );
};

const TenantSettingsEditor = ({
  current,
  saving,
  message,
  onSave,
}: {
  readonly current: TenantSettingsDto;
  readonly saving: boolean;
  readonly message: ReturnType<typeof settingsSaveMessage>;
  readonly onSave: (body: TenantSettingsUpdateRequest) => Promise<void>;
}) => {
  const [draft, setDraft] = useState<TenantSettingsUpdateRequest>({
    companyName: current.companyName,
    contactEmail: current.contactEmail,
    recordingRetentionDays: current.recordingRetentionDays,
    transcriptRetentionDays: current.transcriptRetentionDays,
  });
  return (
    <TenantSettingsForm
      draft={draft}
      onDraftChange={setDraft}
      usageYen={current.aiMonthlyUsageYen}
      limitYen={current.aiMonthlyLimitYen}
      saving={saving}
      message={message}
      onSave={() => void onSave(draft)}
    />
  );
};
