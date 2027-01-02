import { useEffect, useState } from 'react';
import type {
  CallerCompanyListResponse,
  CallerCompanySummary,
  IndustryListResponse,
  IndustrySummary,
} from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';
import type { CallerCompanyDraft } from '../../domain/CallerCompanyDraft';
import { callerCompanyRequestFromDraft } from '../../domain/CallerCompanyDraft';

type IndustryWriteRequest = { readonly name: string };

export const useCallerCompanies = (tenantId: string | null) => {
  const [callerCompanies, setCallerCompanies] = useState<readonly CallerCompanySummary[]>([]);
  const [industries, setIndustries] = useState<readonly IndustrySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [status, setStatus] = useState(0);
  const reload = async () => {
    if (!tenantId) return;
    setLoading(true);
    const [companiesResult, industriesResult] = await Promise.all([
      apiRequest<CallerCompanyListResponse>('GET', `/tenants/${tenantId}/caller-companies`),
      apiRequest<IndustryListResponse>('GET', `/tenants/${tenantId}/industries`),
    ]);
    if (!companiesResult.ok) {
      setMessage(companiesResult.message);
      setStatus(companiesResult.status);
    } else if (!industriesResult.ok) {
      setMessage(industriesResult.message);
      setStatus(industriesResult.status);
    } else {
      setCallerCompanies(companiesResult.data.callerCompanies);
      setIndustries(industriesResult.data.industries);
      setMessage(null);
    }
    setLoading(false);
  };
  useEffect(() => void reload(), [tenantId]);
  const save = async (id: string | null, draft: CallerCompanyDraft) => {
    if (!tenantId) return false;
    const result = await apiRequest<CallerCompanySummary>(
      id ? 'PUT' : 'POST',
      `/tenants/${tenantId}/caller-companies${id ? `/${id}` : ''}`,
      callerCompanyRequestFromDraft(draft),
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
    const result = await apiRequest<void>('DELETE', `/tenants/${tenantId}/caller-companies/${id}`);
    if (!result.ok) {
      setMessage(result.message);
      setStatus(result.status);
      return false;
    }
    await reload();
    return true;
  };
  const saveIndustry = async (id: string | null, name: string) => {
    if (!tenantId) return false;
    const result = await apiRequest<IndustrySummary>(
      id ? 'PUT' : 'POST',
      `/tenants/${tenantId}/industries${id ? `/${id}` : ''}`,
      { name } satisfies IndustryWriteRequest,
    );
    if (!result.ok) {
      setMessage(result.message);
      setStatus(result.status);
      return false;
    }
    await reload();
    return true;
  };
  const removeIndustry = async (id: string) => {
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
  return { callerCompanies, industries, loading, message, status, reload, save, remove, saveIndustry, removeIndustry };
};
