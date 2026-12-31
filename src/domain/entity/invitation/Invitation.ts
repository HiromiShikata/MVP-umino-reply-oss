export type InvitationStatus = 'pending' | 'accepted' | 'expired';

export interface Invitation {
  readonly id: string;
  readonly unsentInvitationId?: string | null;
  readonly tenantId: string;
  readonly email: string;
  readonly roleId: string;
  readonly tokenHash: string;
  readonly status: InvitationStatus;
  readonly expiresAt: string;
  readonly createdAt: string;
}
