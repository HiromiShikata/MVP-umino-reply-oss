import { useCallback, useEffect, useRef, useState } from 'react';
import type { CallListResponse, CallSummary } from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';

export type CallsState =
  | { readonly kind: 'loading'; readonly reload: () => void }
  | { readonly kind: 'loaded'; readonly calls: readonly CallSummary[]; readonly reload: () => void }
  | { readonly kind: 'failed'; readonly status: number; readonly message: string; readonly reload: () => void };

export const useCalls = (tenantId: string): CallsState => {
  const [state, setState] = useState<CallsState>({ kind: 'loading', reload: () => undefined });
  const mounted = useRef(false);
  const requestVersion = useRef(0);
  const reload = useCallback(() => {
    if (!mounted.current) return;
    const version = ++requestVersion.current;
    setState({ kind: 'loading', reload });
    void apiRequest<CallListResponse>('GET', `/tenants/${tenantId}/calls`).then((result) => {
      if (!mounted.current || requestVersion.current !== version) return;
      setState(
        result.ok
          ? { kind: 'loaded', calls: result.data.calls, reload }
          : { kind: 'failed', status: result.status, message: result.message, reload },
      );
    });
  }, [tenantId]);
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
