import type { Organization } from '../../../entity/organization/Organization';
export interface OrganizationUsageCount {
  readonly childOrganizations: number;
  readonly members: number;
  readonly viewers: number;
  readonly knowledgeDocuments: number;
  readonly inquiries: number;
}
export interface OrganizationRepository {
  listByTenant(tenantId: string): Promise<Organization[]>;
  findById(id: string): Promise<Organization | null>;
  insert(org: Organization): Promise<Organization>;
  update(org: Organization): Promise<Organization>;
  remove(id: string): Promise<void>;
  usageCount(id: string): Promise<OrganizationUsageCount>;
  memberCountsByTenant(tenantId: string): Promise<ReadonlyMap<string, number>>;
}
