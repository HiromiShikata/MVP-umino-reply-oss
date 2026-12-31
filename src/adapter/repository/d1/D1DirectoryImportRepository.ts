import type { DirectoryImport } from '../../../domain/entity/directory-import/DirectoryImport';
import type { DirectoryImportRepository } from '../../../domain/usecase/adapter-interface/repository/DirectoryImportRepository';
import type { SqlClient } from '../SqlClient';
export const d1DirectoryImportRepository = (sql: SqlClient): DirectoryImportRepository => ({
  async insert(value) {
    await sql.run(
      'INSERT INTO directory_imports (id, tenant_id, kind, status, row_count, error_count, created_by_user_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [
        value.id,
        value.tenantId,
        value.kind,
        value.status,
        value.rowCount,
        value.errorCount,
        value.createdByUserId,
        value.createdAt,
      ],
    );
  },
  async listByTenant(tenantId) {
    const rows = await sql.all<DirectoryImport>(
      'SELECT id, tenant_id AS tenantId, kind, status, row_count AS rowCount, error_count AS errorCount, created_by_user_id AS createdByUserId, created_at AS createdAt FROM directory_imports WHERE tenant_id = ? ORDER BY created_at DESC, rowid DESC',
      [tenantId],
    );
    return rows;
  },
});
