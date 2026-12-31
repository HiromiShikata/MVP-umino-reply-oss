import type { DirectoryImport } from '../../../entity/directory-import/DirectoryImport';
export interface DirectoryImportRepository {
  insert(value: DirectoryImport): Promise<void>;
  listByTenant(tenantId: string): Promise<DirectoryImport[]>;
}
