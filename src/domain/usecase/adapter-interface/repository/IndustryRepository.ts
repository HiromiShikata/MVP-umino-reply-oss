import type { Industry } from '../../../entity/caller-company/Industry';
export interface IndustryRepository {
  listByTenant(tenantId: string): Promise<readonly Industry[]>;
  findById(tenantId: string, id: string): Promise<Industry | null>;
  findByName(tenantId: string, name: string): Promise<Industry | null>;
  save(industry: Industry): Promise<void>;
  remove(tenantId: string, id: string): Promise<void>;
}
