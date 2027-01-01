export interface UnsentInvitation {
  readonly id: string;
  readonly tenantId: string;
  readonly email: string;
  readonly roleId: string;
  readonly createdAt: string;
  readonly sentAt: string | null;
}

export interface UnsentInvitationRepository {
  list(): Promise<UnsentInvitation[]>;
  markSent(id: string, sentAt: string): Promise<void>;
  delete(id: string): Promise<void>;
}
