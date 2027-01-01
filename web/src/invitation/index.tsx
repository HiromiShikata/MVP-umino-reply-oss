import { Navigate, useParams } from 'react-router';
import { InvitationView } from './adapter/presentation/InvitationView';
import { useInvitation } from './adapter/repository/useInvitation';

export const InvitationPage = () => {
  const { invitationToken = '' } = useParams();
  const { state, accept } = useInvitation(invitationToken);
  if (state.kind === 'joined') return <Navigate to="/account" replace />;
  if (state.kind === 'loading') return <InvitationView kind="loading" />;
  if (state.kind === 'unavailable') return <InvitationView kind="unavailable" message={state.message} />;
  return (
    <InvitationView
      kind="form"
      tenantName={state.invitation.tenantName}
      roleName={state.invitation.roleName}
      email={state.invitation.email}
      busy={state.kind === 'submitting'}
      error={state.kind === 'failed' ? state.message : null}
      onSubmit={(displayName, password) => void accept(displayName, password)}
    />
  );
};
