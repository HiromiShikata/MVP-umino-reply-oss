import { useCallback, useEffect, useState } from 'react';
import type {
  OrganizationListResponse,
  PhoneSettingsDto,
  TenantPhoneNumberAssignmentResponse,
} from '../../../src/contract/v1/dto';
import { SettingsFrame } from '../settings-tabs';
import { useSettingsResource } from '../settings-tabs/adapter/repository/useSettingsResource';
import { settingsSaveMessage } from '../settings-tabs/domain/SettingsSaveMessage';
import { apiRequest } from '../shared/api/apiClient';
import { ScreenState } from '../shared/presentation/ScreenState';
import { PhoneNumberAssignmentSection } from './adapter/presentation/PhoneNumberAssignmentSection';
import { PhoneSettingsForm } from './adapter/presentation/PhoneSettingsForm';

export const PhoneSettingsPage = () => (
  <SettingsFrame active="phone" title="電話の設定">
    {(tenantId) => <PhoneSettingsContainer tenantId={tenantId} />}
  </SettingsFrame>
);

const PhoneSettingsContainer = ({ tenantId }: { readonly tenantId: string }) => {
  const { load, save, saveSettings, reload } = useSettingsResource<PhoneSettingsDto>(tenantId, 'phone');
  const [organizations, setOrganizations] = useState<OrganizationListResponse['organizations']>([]);
  const [assignment, setAssignment] = useState<
    | { readonly kind: 'loading' }
    | { readonly kind: 'loaded'; readonly value: TenantPhoneNumberAssignmentResponse['assignment'] }
    | { readonly kind: 'failed'; readonly message: string }
  >({ kind: 'loading' });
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
  useEffect(() => {
    void apiRequest<TenantPhoneNumberAssignmentResponse>('GET', `/tenants/${tenantId}/phone-number-assignment`).then(
      (result) => {
        if (result.ok) {
          setAssignment({ kind: 'loaded', value: result.data.assignment });
          return;
        }
        if (result.status === 404) {
          setAssignment({ kind: 'loaded', value: null });
          return;
        }
        setAssignment({ kind: 'failed', message: result.message });
      },
    );
  }, [tenantId]);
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
    <div className="flex w-full flex-col gap-5">
      {assignment.kind === 'loaded' && assignment.value !== null ? (
        <PhoneNumberAssignmentSection assignment={assignment.value} />
      ) : assignment.kind === 'failed' ? (
        <div
          className="w-full max-w-[640px] rounded-xl border border-line bg-surface p-5 text-[15px] text-text"
          role="alert"
        >
          {assignment.message}
        </div>
      ) : null}
      <PhoneSettingsEditor
        current={load.value}
        saving={save.kind === 'saving'}
        message={settingsSaveMessage(save)}
        onSave={saveSettings}
        organizations={organizations}
      />
    </div>
  );
};

const PhoneSettingsEditor = ({
  current,
  saving,
  message,
  onSave,
  organizations,
}: {
  readonly organizations: OrganizationListResponse['organizations'];
  readonly current: PhoneSettingsDto;
  readonly saving: boolean;
  readonly message: ReturnType<typeof settingsSaveMessage>;
  readonly onSave: (body: PhoneSettingsDto) => Promise<void>;
}) => {
  const [draft, setDraft] = useState<PhoneSettingsDto>(current);
  return (
    <PhoneSettingsForm
      draft={draft}
      onDraftChange={setDraft}
      organizations={organizations}
      saving={saving}
      message={message}
      onSave={() => void onSave(draft)}
    />
  );
};
