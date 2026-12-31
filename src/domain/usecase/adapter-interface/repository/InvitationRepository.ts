import type { Invitation } from '../../../entity/invitation/Invitation';
export interface InvitationRepository {
  insert(invitation: Invitation): Promise<void>;
  delete(id: string): Promise<void>;
  findByTokenHash(tokenHash: string): Promise<Invitation | null>;
  findPendingByEmail(email: string): Promise<Invitation | null>;
  listByTenant(tenantId: string): Promise<Invitation[]>;
  markAccepted(id: string): Promise<void>;
  addOrganizations(invitationId: string, organizationIds: readonly string[]): Promise<void>;
  listOrganizationIds(invitationId: string): Promise<string[]>;
}
