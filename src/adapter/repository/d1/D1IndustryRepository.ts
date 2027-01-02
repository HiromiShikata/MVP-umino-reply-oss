import type { IndustryRepository } from '../../../domain/usecase/adapter-interface/repository/IndustryRepository';
import type { SqlClient } from '../SqlClient';
export const d1IndustryRepository = (sql: SqlClient): IndustryRepository => ({
  async listByTenant(tenantId) {
    return sql
      .all<{ id: string; tenant_id: string; name: string }>(
        'SELECT id, tenant_id, name FROM industries WHERE tenant_id = ? ORDER BY name, id',
        [tenantId],
      )
      .then((rows) => rows.map((row) => ({ id: row.id, tenantId: row.tenant_id, name: row.name })));
  },
  async findById(tenantId, id) {
    const row = await sql.first<{ id: string; tenant_id: string; name: string }>(
      'SELECT id, tenant_id, name FROM industries WHERE tenant_id = ? AND id = ?',
      [tenantId, id],
    );
    return row && { id: row.id, tenantId: row.tenant_id, name: row.name };
  },
  async findByName(tenantId, name) {
    const row = await sql.first<{ id: string; tenant_id: string; name: string }>(
      'SELECT id, tenant_id, name FROM industries WHERE tenant_id = ? AND name = ?',
      [tenantId, name],
    );
    return row && { id: row.id, tenantId: row.tenant_id, name: row.name };
  },
  async save(industry) {
    await sql.run(
      'INSERT INTO industries (id, tenant_id, name) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name',
      [industry.id, industry.tenantId, industry.name],
    );
  },
  async remove(tenantId, id) {
    await sql.run('DELETE FROM industries WHERE tenant_id = ? AND id = ?', [tenantId, id]);
  },
});
