import { useState } from 'react';
import { Navigate, useParams } from 'react-router';
import { Alert, AlertDescription } from '../components/ui/Alert';
import { ScreenState } from '../shared/presentation/ScreenState';
import { useTenantId } from '../users/adapter/repository/useTenantSession';
import { UserDetailView } from './adapter/presentation/UserDetailView';
import type { UserDetailData } from './adapter/repository/useUserDetail';
import { saveUser, useUserDetail } from './adapter/repository/useUserDetail';

export const UserDetailPage = () => {
  const { userId = '' } = useParams();
  const { signedOut, tenantId } = useTenantId();
  const { state, reload } = useUserDetail(tenantId, userId);
  if (signedOut) return <Navigate to="/login" replace />;
  if (state.kind === 'loading') return <ScreenState kind="loading" />;
  if (state.kind === 'failed')
    return (
      <Alert variant="destructive">
        <AlertDescription>{state.message}</AlertDescription>
      </Alert>
    );
  return (
    <DetailForm
      key={`${state.data.detail.user.id}-${state.data.detail.user.roleId}-${state.data.detail.user.status}`}
      tenantId={tenantId ?? ''}
      data={state.data}
      onSaved={reload}
    />
  );
};

const toggle = (list: readonly string[], id: string): string[] =>
  list.includes(id) ? list.filter((item) => item !== id) : [...list, id];

const DetailForm = ({
  tenantId,
  data,
  onSaved,
}: {
  readonly tenantId: string;
  readonly data: UserDetailData;
  readonly onSaved: () => Promise<void>;
}) => {
  const { detail } = data;
  const [roleId, setRoleId] = useState(detail.user.roleId);
  const [organizationIds, setOrganizationIds] = useState<string[]>([...detail.organizationIds]);
  const [viewableIds, setViewableIds] = useState<string[]>([...detail.viewableOrganizationIds]);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const suspended = detail.user.status === 'suspended';
  const save = async (status: 'active' | 'suspended') => {
    setBusy(true);
    const result = await saveUser(tenantId, detail.user.id, {
      roleId,
      status,
      organizationIds,
      viewableOrganizationIds: viewableIds,
    });
    setBusy(false);
    if (result.ok) {
      setMessage({ tone: 'success', text: status === 'suspended' ? '利用を停止しました。' : '保存しました。' });
      await onSaved();
    } else {
      setMessage({ tone: 'error', text: result.message });
    }
  };
  return (
    <UserDetailView
      email={detail.user.email}
      displayName={detail.user.displayName}
      suspended={suspended}
      roleId={roleId}
      roles={data.roles}
      onRoleChange={setRoleId}
      organizations={data.organizations}
      organizationIds={organizationIds}
      onToggleOrganization={(id) => setOrganizationIds(toggle(organizationIds, id))}
      viewableIds={viewableIds}
      onToggleViewable={(id) => setViewableIds(toggle(viewableIds, id))}
      message={message}
      busy={busy}
      onToggleSuspension={() => void save(suspended ? 'active' : 'suspended')}
      onSave={() => void save(detail.user.status)}
      backHref="/users"
    />
  );
};
