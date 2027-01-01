import type { Invitation } from '../../entity/invitation/Invitation';
import type { User } from '../../entity/user/User';

export interface TenantOwnerInvitationState {
  readonly ownerJoined: boolean;
  readonly validInvitation: Invitation | null;
  readonly expiredInvitation: Invitation | null;
}

export const tenantOwnerInvitationState = (input: {
  readonly invitations: readonly Invitation[];
  readonly users: readonly User[];
  readonly nowIso: string;
}): TenantOwnerInvitationState => {
  const now = Date.parse(input.nowIso);
  const ownerJoined = input.users.some((user) => user.roleKind === 'owner');
  const validInvitation =
    input.invitations.find((invitation) => invitation.status === 'pending' && Date.parse(invitation.expiresAt) > now) ??
    null;
  const expiredInvitation =
    input.invitations
      .filter((invitation) => invitation.status !== 'accepted' && Date.parse(invitation.expiresAt) <= now)
      .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))[0] ?? null;
  return { ownerJoined, validInvitation, expiredInvitation };
};
