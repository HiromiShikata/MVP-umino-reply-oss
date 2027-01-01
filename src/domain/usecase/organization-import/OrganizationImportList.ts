import type { DirectoryImportRepository } from '../adapter-interface/repository/DirectoryImportRepository';
export const organizationImportList =
  (deps: { directoryImportRepository: DirectoryImportRepository }) => (tenantId: string) =>
    deps.directoryImportRepository.listByTenant(tenantId);
