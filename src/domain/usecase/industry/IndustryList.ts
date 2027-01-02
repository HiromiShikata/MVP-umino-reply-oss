import type { IndustryRepository } from '../adapter-interface/repository/IndustryRepository';
export const industryList = (deps: { industryRepository: IndustryRepository }) => (tenantId: string) =>
  deps.industryRepository.listByTenant(tenantId);
