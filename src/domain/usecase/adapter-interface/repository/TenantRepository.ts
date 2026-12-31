import type { Tenant } from '../../../entity/tenant/Tenant';
export interface TenantUsageCounts {
  readonly users: number;
  readonly organizations: number;
  readonly inquiries: number;
  readonly calls: number;
  readonly callDurationSeconds?: number;
  readonly answerDocuments: number;
}
export type TenantListUsageCounts = Pick<TenantUsageCounts, 'users' | 'inquiries' | 'calls'>;
export interface TenantRepository {
  findById(id: string): Promise<Tenant | null>;
  list(): Promise<Tenant[]>;
  updateStatus(id: string, status: Tenant['status']): Promise<void>;
  insert(tenant: Tenant): Promise<void>;
  usageCounts(id: string): Promise<TenantUsageCounts>;
  listUsageCounts(): Promise<ReadonlyMap<string, TenantListUsageCounts>>;
}
