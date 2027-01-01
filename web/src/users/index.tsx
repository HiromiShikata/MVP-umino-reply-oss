import { useState } from 'react';
import { Navigate } from 'react-router';
import { ScreenState } from '../shared/presentation/ScreenState';
import { UsersListView, type UsersTab } from './adapter/presentation/UsersListView';
import { useTenantId } from './adapter/repository/useTenantSession';
import { createInvitation, useUsersPage } from './adapter/repository/useUserAdmin';
import { filterUsersByQuery } from './domain/UserSearch';

export const UsersPage = () => {
  const { signedOut, tenantId } = useTenantId();
  const { state, reload } = useUsersPage(tenantId);
  const [tab, setTab] = useState<UsersTab>('users');
  const [query, setQuery] = useState('');
  const [organizationId, setOrganizationId] = useState('');
  const [inviteError, setInviteError] = useState<string | null>(null);
  if (signedOut) return <Navigate to="/login" replace />;
  if (state.kind === 'loading') return <ScreenState kind="loading" />;
  if (state.kind === 'failed')
    return (
      <ScreenState
        kind="failure"
        failure={{ status: state.status, message: state.message }}
        onReload={() => void reload()}
        onBack={() => window.history.back()}
      />
    );
  const { users, invitations, roles, organizations } = state.data;
  const organizationName = organizations.find((organization) => organization.id === organizationId)?.name ?? '';
  const filtered = filterUsersByQuery(users, query).filter(
    (user) => organizationId === '' || user.organizationNames.includes(organizationName),
  );
  const onInvite = async (email: string, roleId: string) => {
    if (tenantId === null) return undefined;
    const result = await createInvitation(tenantId, email, roleId);
    if (result.ok) {
      setInviteError(null);
      await reload();
      return true;
    }
    setInviteError(result.message);
    return false;
  };
  return (
    <UsersListView
      tab={tab}
      onTabChange={setTab}
      userCount={users.length}
      invitations={invitations}
      users={filtered}
      roles={roles}
      organizations={organizations}
      query={query}
      onQueryChange={setQuery}
      organizationId={organizationId}
      onOrganizationChange={setOrganizationId}
      inviteError={inviteError}
      onInvite={onInvite}
      userHref={(userId) => `/users/${userId}`}
      importHref="/users/import"
    />
  );
};
