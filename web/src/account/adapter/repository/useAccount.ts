import { useCallback, useEffect, useState } from 'react';
import type { AccountReadResponse, ApiSessionUser } from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';
import { SESSION_CHANGED_EVENT } from '../../../shell/adapter/repository/useCurrentSession';

export type AccountLoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'loaded'; readonly user: ApiSessionUser }
  | { readonly kind: 'unauthenticated' }
  | { readonly kind: 'failed'; readonly message: string; readonly status: number };

export const useAccount = () => {
  const [state, setState] = useState<AccountLoadState>({ kind: 'loading' });
  const load = useCallback(async () => {
    const result = await apiRequest<AccountReadResponse>('GET', '/account');
    if (result.ok) {
      setState({ kind: 'loaded', user: result.data.user });
    } else if (result.status === 401) {
      setState({ kind: 'unauthenticated' });
    } else {
      setState({ kind: 'failed', message: result.message, status: result.status });
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { state, reload: load };
};

export type PasswordChangeState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'submitting' }
  | { readonly kind: 'failed'; readonly message: string }
  | { readonly kind: 'changed' };

export const usePasswordChange = () => {
  const [state, setState] = useState<PasswordChangeState>({ kind: 'idle' });
  const changePassword = async (currentPassword: string, newPassword: string) => {
    setState({ kind: 'submitting' });
    const result = await apiRequest<void>('POST', '/account/password', { currentPassword, newPassword });
    setState(result.ok ? { kind: 'changed' } : { kind: 'failed', message: result.message });
  };
  return { state, changePassword };
};

export type ProfileUpdateState = PasswordChangeState;

export const useProfileUpdate = () => {
  const [state, setState] = useState<ProfileUpdateState>({ kind: 'idle' });
  const updateProfile = async (displayName: string, email: string) => {
    setState({ kind: 'submitting' });
    const result = await apiRequest<AccountReadResponse>('PUT', '/account', { displayName, email });
    if (result.ok) {
      window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
    }
    setState(result.ok ? { kind: 'changed' } : { kind: 'failed', message: result.message });
  };
  return { state, updateProfile };
};
