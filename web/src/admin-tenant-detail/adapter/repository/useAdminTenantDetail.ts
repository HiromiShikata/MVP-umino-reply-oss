import { useEffect, useState } from 'react';
import type {
  TenantAiUsage,
  TenantDetailResponse,
  TenantOwnerInvitationResendResponse,
  TenantStatusChangeResponse,
  TenantSummary,
} from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';

export interface TenantUsage {
  readonly users: number;
  readonly organizations: number;
  readonly inquiries: number;
  readonly calls: number;
  readonly callDurationSeconds: number;
  readonly answerDocuments: number;
}

export const useAdminTenantDetail = (tenantId: string | undefined) => {
  const [phoneNumbers, setPhoneNumbers] = useState<TenantDetailResponse['phoneNumbers']>([]);
  const [tenant, setTenant] = useState<TenantSummary | null>(null);
  const [usage, setUsage] = useState<TenantUsage | null>(null);
  const [aiUsage, setAiUsage] = useState<TenantAiUsage | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [status, setStatus] = useState(0);
  const [loading, setLoading] = useState(true);
  const [expiredOwnerInvitation, setExpiredOwnerInvitation] =
    useState<TenantDetailResponse['expiredOwnerInvitation']>(null);
  const [resendingOwnerInvitation, setResendingOwnerInvitation] = useState(false);

  const reload = async () => {
    if (!tenantId) return;
    setLoading(true);
    const result = await apiRequest<TenantDetailResponse>('GET', `/admin/tenants/${tenantId}`);
    if (result.ok) {
      setTenant(result.data.tenant);
      setPhoneNumbers(result.data.phoneNumbers);
      setUsage(result.data.usage);
      setAiUsage(result.data.aiUsage);
      setExpiredOwnerInvitation(result.data.expiredOwnerInvitation);
    } else {
      setMessage(result.message);
      setStatus(result.status);
    }
    setLoading(false);
  };

  useEffect(() => {
    void reload();
  }, [tenantId]);

  const registerPhoneNumber = async (phoneNumber: string) => {
    if (!tenantId) return;
    const result = await apiRequest<{ phoneNumber: { id: string; phoneNumber: string } }>(
      'POST',
      `/admin/tenants/${tenantId}/phone-numbers`,
      { phoneNumber },
    );
    if (result.ok)
      setPhoneNumbers((current) => [
        ...current.filter((line) => line.id !== result.data.phoneNumber.id),
        result.data.phoneNumber,
      ]);
    else setMessage(result.message);
  };
  const removePhoneNumber = async (phoneLineId: string) => {
    if (!tenantId) return;
    const result = await apiRequest<{ phoneNumber: null }>(
      'DELETE',
      `/admin/tenants/${tenantId}/phone-numbers/${phoneLineId}`,
    );
    if (result.ok) setPhoneNumbers((current) => current.filter((line) => line.id !== phoneLineId));
    else setMessage(result.message);
  };

  const changeStatus = async (status: 'active' | 'suspended') => {
    if (!tenantId) return;
    const result = await apiRequest<TenantStatusChangeResponse>('PUT', `/admin/tenants/${tenantId}/status`, { status });
    if (result.ok) setTenant(result.data.tenant);
    else setMessage(result.message);
  };

  const resendOwnerInvitation = async () => {
    if (!tenantId || resendingOwnerInvitation) return;
    setMessage(null);
    setResendingOwnerInvitation(true);
    const result = await apiRequest<TenantOwnerInvitationResendResponse>(
      'PUT',
      `/admin/tenants/${tenantId}/owner-invitation`,
    );
    if (result.ok) setExpiredOwnerInvitation(null);
    else setMessage(result.message);
    setResendingOwnerInvitation(false);
  };

  return {
    tenant,
    phoneNumbers,
    usage,
    aiUsage,
    message,
    status,
    loading,
    reload,
    expiredOwnerInvitation,
    resendingOwnerInvitation,
    changeStatus,
    registerPhoneNumber,
    removePhoneNumber,
    resendOwnerInvitation,
  };
};
