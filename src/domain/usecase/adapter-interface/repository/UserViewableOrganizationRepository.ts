export interface UserViewableOrganizationRepository {
  listOrganizationIdsByUser(userId: string): Promise<string[]>;
  replaceForUser(userId: string, organizationIds: readonly string[]): Promise<void>;
}
