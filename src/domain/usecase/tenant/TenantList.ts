import type { Tenant } from '../../entity/tenant/Tenant';
import type { TenantRepository } from '../adapter-interface/repository/TenantRepository';

export const tenantList = (deps: { readonly tenantRepository: TenantRepository }) => (): Promise<Tenant[]> =>
  deps.tenantRepository.list();
