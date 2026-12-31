import { useEffect, useState } from 'react';
import type { RoleSummary } from '../../../../../src/contract/v1/dto';
import type { Permission } from '../../../../../src/domain/entity/permission/Permission';
import { useRoles } from '../../../roles/adapter/repository/useRoles';
import { apiRequest } from '../../../shared/api/apiClient';
export const useRoleForm = (tenantId: string | null, roleId: string | undefined) => {
  const roles = useRoles(tenantId);
  const [role, setRole] = useState<RoleSummary | null>(null);
  useEffect(() => {
    if (!tenantId || !roleId) return;
    void apiRequest<{ role: RoleSummary }>('GET', `/tenants/${tenantId}/roles/${roleId}`).then((result) => {
      if (result.ok) setRole(result.data.role);
    });
  }, [tenantId, roleId]);
  const save = async (id: string | null, name: string, permissions: readonly Permission[]) => {
    const ok = await roles.save(id, name, permissions);
    if (ok) window.location.assign('/roles');
    return ok;
  };
  return { ...roles, role, save };
};
