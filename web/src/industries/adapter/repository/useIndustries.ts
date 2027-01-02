import { useEffect, useState } from 'react';
import type { IndustryListResponse, IndustrySummary } from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';
import type { IndustryDraft } from '../../domain/IndustryDraft';

export const useIndustries = (tenantId: string | null) => {
  const [industries, setIndustries] = useState<readonly IndustrySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [status, setStatus] = useState(0);
  const reload = async () => {
    if (!tenantId) return;
    setLoading(true);
    const result = await apiRequest<IndustryListResponse>('GET', `/tenants/${tenantId}/industries`);
    if (result.ok) setIndustries(result.data.industries);
    else {
      setMessage(result.message);
      setStatus(result.status);
    }
    setLoading(false);
  };
  useEffect(() => void reload(), [tenantId]);
  const save = async (id: string | null, draft: IndustryDraft) => {
    if (!tenantId) return false;
    const result = await apiRequest<IndustrySummary>(
      id ? 'PUT' : 'POST',
      `/tenants/${tenantId}/industries${id ? `/${id}` : ''}`,
      { name: draft.name.trim() },
    );
    if (!result.ok) {
      setMessage(result.message);
      setStatus(result.status);
      return false;
    }
    await reload();
    return true;
  };
  const remove = async (id: string) => {
    if (!tenantId) return false;
    const result = await apiRequest<void>('DELETE', `/tenants/${tenantId}/industries/${id}`);
    if (!result.ok) {
      setMessage(result.message);
      setStatus(result.status);
      return false;
    }
    await reload();
    return true;
  };
  return { industries, loading, message, status, reload, save, remove };
};
