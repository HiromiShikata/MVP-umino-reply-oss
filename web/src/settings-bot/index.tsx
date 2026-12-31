import { useState } from 'react';
import type { BotSettingsDto } from '../../../src/contract/v1/dto';
import { SettingsFrame } from '../settings-tabs';
import { useSettingsResource } from '../settings-tabs/adapter/repository/useSettingsResource';
import { settingsSaveMessage } from '../settings-tabs/domain/SettingsSaveMessage';
import { ScreenState } from '../shared/presentation/ScreenState';
import { BotSettingsForm } from './adapter/presentation/BotSettingsForm';
import { botIconProblem, readAsDataUrl } from './domain/BotIconFile';

export const BotSettingsPage = () => (
  <SettingsFrame active="bot" title="ボットの設定">
    {(tenantId) => <BotSettingsContainer tenantId={tenantId} />}
  </SettingsFrame>
);

const BotSettingsContainer = ({ tenantId }: { readonly tenantId: string }) => {
  const { load, save, saveSettings, reload } = useSettingsResource<BotSettingsDto>(tenantId, 'bot');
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
    <BotSettingsEditor
      current={load.value}
      saving={save.kind === 'saving'}
      message={settingsSaveMessage(save)}
      onSave={saveSettings}
    />
  );
};

const BotSettingsEditor = ({
  current,
  saving,
  message,
  onSave,
}: {
  readonly current: BotSettingsDto;
  readonly saving: boolean;
  readonly message: ReturnType<typeof settingsSaveMessage>;
  readonly onSave: (body: BotSettingsDto) => Promise<void>;
}) => {
  const [draft, setDraft] = useState<BotSettingsDto>(current);
  const [iconError, setIconError] = useState<string | null>(null);
  return (
    <BotSettingsForm
      draft={draft}
      onDraftChange={setDraft}
      iconError={iconError}
      onIconSelected={(file) => {
        const problem = botIconProblem(file);
        if (problem !== null) {
          setIconError(problem);
          return;
        }
        setIconError(null);
        void readAsDataUrl(file).then((iconDataUrl) => setDraft((previous) => ({ ...previous, iconDataUrl })));
      }}
      saving={saving}
      message={message}
      onSave={() => void onSave(draft)}
    />
  );
};
