import { useCallback, useEffect, useState } from 'react';
import type {
  InvitationCreateResponse,
  InvitationListItem,
  InvitationListResponse,
  OrganizationListResponse,
  OrganizationSummary,
  RoleListResponse,
  RoleSummary,
  UserListItem,
  UserListResponse,
} from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';

export type LoadState<T> =
  | { readonly kind: 'loading' }
  | { readonly kind: 'loaded'; readonly data: T }
  | { readonly kind: 'failed'; readonly message: string; readonly status: number };

export type UsersPageData = {
  readonly users: readonly UserListItem[];
  readonly invitations: readonly InvitationListItem[];
  readonly roles: readonly RoleSummary[];
  readonly organizations: readonly OrganizationSummary[];
};

export const useUsersPage = (tenantId: string | null) => {
  const [state, setState] = useState<LoadState<UsersPageData>>({ kind: 'loading' });
  const reload = useCallback(async () => {
    if (tenantId === null) return;
    const [users, invitations, roles, organizations] = await Promise.all([
      apiRequest<UserListResponse>('GET', `/tenants/${tenantId}/users`),
      apiRequest<InvitationListResponse>('GET', `/tenants/${tenantId}/invitations`),
      apiRequest<RoleListResponse>('GET', `/tenants/${tenantId}/roles`),
      apiRequest<OrganizationListResponse>('GET', `/tenants/${tenantId}/organizations`),
    ]);
    const results = [users, invitations, roles, organizations];
    const failed = results.find((result) => !result.ok);
    if (failed !== undefined && !failed.ok) {
      setState({ kind: 'failed', message: failed.message, status: failed.status });
      return;
    }
    if (!users.ok || !invitations.ok || !roles.ok || !organizations.ok) return;
    setState({
      kind: 'loaded',
      data: {
        users: users.data.users,
        invitations: invitations.data.invitations,
        roles: roles.data.roles,
        organizations: organizations.data.organizations,
      },
    });
  }, [tenantId]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { state, reload };
};

export const createInvitation = (tenantId: string, email: string, roleId: string) =>
  apiRequest<InvitationCreateResponse>('POST', `/tenants/${tenantId}/invitations`, { email, roleId });
