import { useEffect, useState } from 'react';
import type { ApiSessionUser, SessionReadResponse } from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';

export type CurrentSessionState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'signedIn'; readonly user: ApiSessionUser }
  | { readonly kind: 'signedOut' };

export const SESSION_CHANGED_EVENT = 'session-changed';

export const useCurrentSession = (): CurrentSessionState => {
  const [state, setState] = useState<CurrentSessionState>({ kind: 'loading' });
  useEffect(() => {
    let active = true;
    const load = () =>
      void apiRequest<SessionReadResponse>('GET', '/session').then((result) => {
        if (!active) {
          return;
        }
        setState(result.ok ? { kind: 'signedIn', user: result.data.user } : { kind: 'signedOut' });
      });
    load();
    window.addEventListener(SESSION_CHANGED_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(SESSION_CHANGED_EVENT, load);
    };
  }, []);
  return state;
};

export const signOutRequest = () => apiRequest<void>('DELETE', '/session');
