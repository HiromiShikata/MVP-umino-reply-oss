import { useState } from 'react';
import type { SessionCreateResponse } from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';

export type SignInState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'submitting' }
  | { readonly kind: 'failed'; readonly message: string }
  | { readonly kind: 'signedIn' };

export const useSignIn = () => {
  const [state, setState] = useState<SignInState>({ kind: 'idle' });
  const signIn = async (email: string, password: string) => {
    setState({ kind: 'submitting' });
    const result = await apiRequest<SessionCreateResponse>('POST', '/session', { email, password });
    if (result.ok) {
      setState({ kind: 'signedIn' });
      return;
    }
    setState({ kind: 'failed', message: result.message });
  };
  return { state, signIn };
};
