import { useCurrentSession } from '../../../shell/adapter/repository/useCurrentSession';

export const useTenantId = (): { readonly signedOut: boolean; readonly tenantId: string | null } => {
  const session = useCurrentSession();
  if (session.kind === 'signedOut') return { signedOut: true, tenantId: null };
  if (session.kind === 'loading') return { signedOut: false, tenantId: null };
  return { signedOut: false, tenantId: session.user.tenantId };
};
