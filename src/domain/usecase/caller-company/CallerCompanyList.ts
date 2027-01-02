import type { CallerCompanyRepository } from '../adapter-interface/repository/CallerCompanyRepository';
export const callerCompanyList = (deps: { callerCompanyRepository: CallerCompanyRepository }) => (tenantId: string) =>
  deps.callerCompanyRepository.listByTenant(tenantId);
