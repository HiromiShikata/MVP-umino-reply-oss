import { useCallback, useEffect, useState } from 'react';
import type {
  OrganizationListResponse,
  OrganizationSummary,
  RoleListResponse,
  RoleSummary,
  UserDetailResponse,
  UserUpdateRequest,
} from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';

export type DetailLoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'loaded'; readonly data: UserDetailData }
  | { readonly kind: 'failed'; readonly message: string };

export type UserDetailData = {
  readonly detail: UserDetailResponse;
  readonly roles: readonly RoleSummary[];
  readonly organizations: readonly OrganizationSummary[];
};

export const useUserDetail = (tenantId: string | null, userId: string) => {
  const [state, setState] = useState<DetailLoadState>({ kind: 'loading' });
  const reload = useCallback(async () => {
    if (tenantId === null) return;
    const [detail, roles, organizations] = await Promise.all([
      apiRequest<UserDetailResponse>('GET', `/tenants/${tenantId}/users/${userId}`),
      apiRequest<RoleListResponse>('GET', `/tenants/${tenantId}/roles`),
      apiRequest<OrganizationListResponse>('GET', `/tenants/${tenantId}/organizations`),
    ]);
    const failed = [detail, roles, organizations].find((result) => !result.ok);
    if (failed !== undefined && !failed.ok) {
      setState({ kind: 'failed', message: failed.message });
      return;
    }
    if (!detail.ok || !roles.ok || !organizations.ok) return;
    setState({
      kind: 'loaded',
      data: { detail: detail.data, roles: roles.data.roles, organizations: organizations.data.organizations },
    });
  }, [tenantId, userId]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { state, reload };
};

export const saveUser = (tenantId: string, userId: string, input: UserUpdateRequest) =>
  apiRequest<UserDetailResponse>('PUT', `/tenants/${tenantId}/users/${userId}`, input);
