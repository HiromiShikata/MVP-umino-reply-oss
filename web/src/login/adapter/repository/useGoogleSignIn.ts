import { useEffect, useState } from 'react';
import type { AuthConfigResponse, SessionCreateResponse } from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';
import { SESSION_CHANGED_EVENT } from '../../../shell/adapter/repository/useCurrentSession';
import type { SignInState } from './useSignIn';

export const useGoogleClientId = (enabled = true): string | null | undefined => {
  const [clientId, setClientId] = useState<string | null | undefined>(enabled ? undefined : null);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    apiRequest<AuthConfigResponse>('GET', '/auth/config')
      .then((result) => {
        if (active) setClientId(result.ok ? result.data.googleClientId : null);
      })
      .catch(() => {
        if (active) setClientId(null);
      });
    return () => {
      active = false;
    };
  }, [enabled]);
  return clientId;
};

export const useGoogleCredential = () => {
  const [state, setState] = useState<SignInState>({ kind: 'idle' });
  const signInWithCredential = async (idToken: string) => {
    setState({ kind: 'submitting' });
    const result = await apiRequest<SessionCreateResponse>('POST', '/session/google', { idToken });
    if (result.ok) {
      window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
      setState({ kind: 'signedIn' });
      return;
    }
    setState({ kind: 'failed', message: result.message });
  };
  return { state, signInWithCredential };
};
