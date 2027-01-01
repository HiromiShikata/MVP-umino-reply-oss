import { useEffect, useState } from 'react';
import type { InvitationPreviewResponse, SessionCreateResponse } from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';
import { SESSION_CHANGED_EVENT } from '../../../shell/adapter/repository/useCurrentSession';

export type InvitationState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'unavailable'; readonly message: string }
  | { readonly kind: 'ready'; readonly invitation: InvitationPreviewResponse }
  | { readonly kind: 'submitting'; readonly invitation: InvitationPreviewResponse }
  | { readonly kind: 'failed'; readonly invitation: InvitationPreviewResponse; readonly message: string }
  | { readonly kind: 'joined' };

export const useInvitation = (token: string) => {
  const [state, setState] = useState<InvitationState>({ kind: 'loading' });
  useEffect(() => {
    let active = true;
    void apiRequest<InvitationPreviewResponse>('GET', `/invitations/${encodeURIComponent(token)}`).then((result) => {
      if (!active) return;
      setState(
        result.ok ? { kind: 'ready', invitation: result.data } : { kind: 'unavailable', message: result.message },
      );
    });
    return () => {
      active = false;
    };
  }, [token]);
  const accept = async (displayName: string, password: string) => {
    if (state.kind !== 'ready' && state.kind !== 'failed') return;
    const invitation = state.invitation;
    setState({ kind: 'submitting', invitation });
    const result = await apiRequest<SessionCreateResponse>('POST', `/invitations/${encodeURIComponent(token)}/accept`, {
      displayName,
      password,
    });
    if (result.ok) {
      window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
      setState({ kind: 'joined' });
      return;
    }
    setState({ kind: 'failed', invitation, message: result.message });
  };
  return { state, accept };
};
