import { useEffect, useState } from 'react';
import type { TenantListItem, TenantListResponse } from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';
export const useAdminTenants = () => {
  const [tenants, setTenants] = useState<readonly TenantListItem[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState(0);
  const reload = async () => {
    const result = await apiRequest<TenantListResponse>('GET', '/admin/tenants');
    if (result.ok) {
      setTenants(result.data.tenants);
      setLoaded(true);
    } else {
      setMessage(result.message);
      setStatus(result.status);
    }
  };
  useEffect(() => {
    void reload();
  }, []);
  const create = async (name: string, ownerEmail: string) => {
    const result = await apiRequest<unknown>('POST', '/admin/tenants', { name, ownerEmail });
    if (!result.ok) {
      setMessage(result.message);
      return false;
    }
    setMessage(null);
    await reload();
    return true;
  };
  return { tenants, message, loaded, status, reload, create };
};
