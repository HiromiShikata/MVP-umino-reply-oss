import { useEffect, useState } from 'react';
import type { RoleCreateResponse, RoleListResponse, RoleSummary } from '../../../../../src/contract/v1/dto';
import type { Permission } from '../../../../../src/domain/entity/permission/Permission';
import { apiRequest } from '../../../shared/api/apiClient';
export const useRoles = (tenantId: string | null) => {
  const [roles, setRoles] = useState<readonly RoleSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [status, setStatus] = useState(0);
  const reload = async () => {
    if (!tenantId) return;
    setLoading(true);
    const result = await apiRequest<RoleListResponse>('GET', `/tenants/${tenantId}/roles`);
    if (result.ok) setRoles(result.data.roles);
    else {
      setMessage(result.message);
      setStatus(result.status);
    }
    setLoading(false);
  };
  useEffect(() => {
    void reload();
  }, [tenantId]);
  const save = async (roleId: string | null, name: string, permissions: readonly Permission[]) => {
    if (!tenantId) return false;
    const result = await apiRequest<RoleCreateResponse>(
      roleId ? 'PUT' : 'POST',
      `/tenants/${tenantId}/roles${roleId ? `/${roleId}` : ''}`,
      { name, permissions },
    );
    if (!result.ok) {
      setMessage(result.message);
      return false;
    }
    await reload();
    return true;
  };
  const remove = async (roleId: string) => {
    if (!tenantId) return false;
    const result = await apiRequest<void>('DELETE', `/tenants/${tenantId}/roles/${roleId}`);
    if (!result.ok) {
      setMessage(result.message);
      return false;
    }
    await reload();
    return true;
  };
  return { roles, loading, message, status, reload, save, remove };
};
