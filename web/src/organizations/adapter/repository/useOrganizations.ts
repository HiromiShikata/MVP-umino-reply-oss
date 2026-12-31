import { useEffect, useState } from 'react';
import type { OrganizationListResponse, OrganizationSummary } from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';
export const useOrganizations = (tenantId: string | null) => {
  const [organizations, setOrganizations] = useState<readonly OrganizationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [status, setStatus] = useState(0);
  const reload = async () => {
    if (tenantId === null) return;
    setLoading(true);
    setMessage(null);
    const result = await apiRequest<OrganizationListResponse>('GET', `/tenants/${tenantId}/organizations`);
    if (result.ok) setOrganizations(result.data.organizations);
    else {
      setMessage(result.message);
      setStatus(result.status);
    }
    setLoading(false);
  };
  useEffect(() => {
    void reload();
  }, [tenantId]);
  const write = async (method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown) => {
    const result = await apiRequest<unknown>(method, path, body);
    if (!result.ok) {
      setMessage(result.message);
      return false;
    }
    await reload();
    return true;
  };
  return { organizations, loading, message, status, reload, write };
};
