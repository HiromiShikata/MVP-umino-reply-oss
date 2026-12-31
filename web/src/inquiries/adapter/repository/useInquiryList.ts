import { useEffect, useState } from 'react';
import type { InquiryListResponse } from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';

export const useInquiryList = (tenantId: string | null, search: string) => {
  const [state, setState] = useState<{
    loading: boolean;
    data: InquiryListResponse | null;
    error: { readonly status: number; readonly message: string } | null;
  }>({
    loading: true,
    data: null,
    error: null,
  });
  useEffect(() => {
    if (!tenantId) return;
    let active = true;
    setState({ loading: true, data: null, error: null });
    void apiRequest<InquiryListResponse>('GET', `/tenants/${tenantId}/inquiries${search}`).then((result) => {
      if (!active) return;
      setState(
        result.ok
          ? { loading: false, data: result.data, error: null }
          : { loading: false, data: null, error: { status: result.status, message: result.message } },
      );
    });
    return () => {
      active = false;
    };
  }, [tenantId, search]);
  return {
    ...state,
    reload: () => {
      setState({ loading: true, data: null, error: null });
      void apiRequest<InquiryListResponse>('GET', `/tenants/${tenantId}/inquiries${search}`).then((result) =>
        setState(
          result.ok
            ? { loading: false, data: result.data, error: null }
            : { loading: false, data: null, error: { status: result.status, message: result.message } },
        ),
      );
    },
  };
};
