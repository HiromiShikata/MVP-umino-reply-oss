import type { CallerCompany } from '../../../entity/caller-company/CallerCompany';
export interface CallerCompanyRepository {
  listByTenant(tenantId: string): Promise<readonly CallerCompany[]>;
  findById(tenantId: string, id: string): Promise<CallerCompany | null>;
  findByPhoneNumber(tenantId: string, phoneNumber: string): Promise<CallerCompany | null>;
  findByName(tenantId: string, name: string): Promise<CallerCompany | null>;
  save(company: CallerCompany): Promise<void>;
  remove(tenantId: string, id: string): Promise<void>;
}
