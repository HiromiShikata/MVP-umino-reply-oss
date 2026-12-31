import { useCallback, useEffect, useState } from 'react';
import type {
  ErrorReportRequest,
  InquiryAssigneeUpdateRequest,
  InquiryDetailResponse,
  InquiryHandoffUpdateRequest,
  InquiryMessageReplyResponse,
} from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';

type DetailState = {
  readonly loading: boolean;
  readonly data: InquiryDetailResponse | null;
  readonly error: string | null;
  readonly notFound: boolean;
};

export const useInquiryDetail = (tenantId: string | null, inquiryId: string | undefined) => {
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState<DetailState>({ loading: true, data: null, error: null, notFound: false });
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  useEffect(() => {
    if (!tenantId || !inquiryId) return;
    let active = true;
    setState({ loading: true, data: null, error: null, notFound: false });
    void apiRequest<InquiryDetailResponse>('GET', `/tenants/${tenantId}/inquiries/${inquiryId}`).then((result) => {
      if (!active) return;
      setState(
        result.ok
          ? { loading: false, data: result.data, error: null, notFound: false }
          : { loading: false, data: null, error: result.message, notFound: result.status === 404 },
      );
    });
    return () => {
      active = false;
    };
  }, [tenantId, inquiryId, reloadKey]);

  const request = useCallback(
    async <T>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown) => {
      const result = await apiRequest<T>(method, `/tenants/${tenantId}/inquiries/${inquiryId}${path}`, body);
      if (!result.ok) setState((current) => ({ ...current, error: result.message }));
      return result;
    },
    [tenantId, inquiryId],
  );
  const updateHandoff = (body: InquiryHandoffUpdateRequest) => request<void>('PUT', '/handoff', body);
  const updateAssignee = (body: InquiryAssigneeUpdateRequest) => request<void>('PUT', '/assignee', body);
  const reportError = (messageId: string, body: ErrorReportRequest) =>
    request<void>('POST', `/messages/${messageId}/error-reports`, body);
  const reply = (body: { readonly body: string }) => request<InquiryMessageReplyResponse>('POST', '/messages', body);
  const deleteInquiry = () => request<void>('DELETE', '');
  return { ...state, reload, updateHandoff, updateAssignee, reportError, reply, deleteInquiry };
};
