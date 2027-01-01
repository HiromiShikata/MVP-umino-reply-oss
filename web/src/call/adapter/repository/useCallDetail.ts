import { useCallback, useEffect, useRef, useState } from 'react';
import type { CallSummary, CallTranscriptResponse } from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';

export type CallDetailState =
  | { readonly kind: 'loading'; readonly reload: () => void }
  | {
      readonly kind: 'loaded';
      readonly call: CallSummary;
      readonly segments: CallTranscriptResponse['segments'];
      readonly reload: () => void;
    }
  | { readonly kind: 'failed'; readonly status: number; readonly message: string; readonly reload: () => void };

export const useCallDetail = (tenantId: string, inquiryId: string): CallDetailState => {
  const [state, setState] = useState<CallDetailState>({ kind: 'loading', reload: () => undefined });
  const mounted = useRef(false);
  const requestVersion = useRef(0);
  const reload = useCallback(() => {
    if (!mounted.current) return;
    const version = ++requestVersion.current;
    setState({ kind: 'loading', reload });
    const base = `/tenants/${tenantId}/calls/${inquiryId}`;
    void Promise.all([
      apiRequest<CallSummary>('GET', base),
      apiRequest<CallTranscriptResponse>('GET', `${base}/transcript`),
    ]).then(([call, transcript]) => {
      if (!mounted.current || requestVersion.current !== version) return;
      setState(
        call.ok
          ? { kind: 'loaded', call: call.data, segments: transcript.ok ? transcript.data.segments : [], reload }
          : { kind: 'failed', status: call.status, message: call.message, reload },
      );
    });
  }, [tenantId, inquiryId]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  return { ...state, reload };
};
