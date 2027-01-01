export interface UserOrganizationRepository {
  listOrganizationIdsByUser(userId: string): Promise<string[]>;
  replaceForUser(userId: string, organizationIds: readonly string[]): Promise<void>;
}
