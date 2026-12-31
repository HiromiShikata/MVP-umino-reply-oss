import type { Tenant } from '../../../domain/entity/tenant/Tenant';
import type { TenantRepository } from '../../../domain/usecase/adapter-interface/repository/TenantRepository';
import type { SqlClient } from '../SqlClient';

interface TenantRow {
  id: string;
  name: string;
  status: Tenant['status'];
  created_at: string;
}

const toTenant = (row: TenantRow): Tenant => ({
  id: row.id,
  name: row.name,
  status: row.status,
  createdAt: row.created_at,
});

export const d1TenantRepository = (sql: SqlClient): TenantRepository => ({
  async findById(tenantId) {
    const row = await sql.first<TenantRow>('SELECT id, name, status, created_at FROM tenants WHERE id = ?', [tenantId]);
    return row ? toTenant(row) : null;
  },
  async list() {
    const rows = await sql.all<TenantRow>('SELECT id, name, status, created_at FROM tenants ORDER BY created_at, id');
    return rows.map(toTenant);
  },
  async updateStatus(tenantId, status) {
    await sql.run('UPDATE tenants SET status = ? WHERE id = ?', [status, tenantId]);
  },
  async usageCounts(tenantId) {
    const counts = await Promise.all([
      sql.first<{ n: number }>('SELECT COUNT(*) n FROM users WHERE tenant_id = ?', [tenantId]),
      sql.first<{ n: number }>('SELECT COUNT(*) n FROM organizations WHERE tenant_id = ?', [tenantId]),
      sql.first<{ n: number }>('SELECT COUNT(*) n FROM inquiries WHERE tenant_id = ?', [tenantId]),
      sql.first<{ n: number }>(
        'SELECT COUNT(*) n FROM inquiry_calls c JOIN inquiries i ON i.id = c.inquiry_id WHERE i.tenant_id = ?',
        [tenantId],
      ),
      sql.first<{ n: number }>('SELECT COUNT(*) n FROM knowledge_documents WHERE tenant_id = ?', [tenantId]),
      sql.first<{ n: number }>(
        `SELECT COALESCE(SUM(CAST(strftime('%s', ended_at) AS INTEGER) - CAST(strftime('%s', started_at) AS INTEGER)), 0) n FROM inquiry_calls c JOIN inquiries i ON i.id = c.inquiry_id WHERE i.tenant_id = ? AND ended_at IS NOT NULL`,
        [tenantId],
      ),
    ]);
    return {
      users: counts[0]?.n ?? 0,
      organizations: counts[1]?.n ?? 0,
      inquiries: counts[2]?.n ?? 0,
      calls: counts[3]?.n ?? 0,
      answerDocuments: counts[4]?.n ?? 0,
      callDurationSeconds: counts[5]?.n ?? 0,
    };
  },
  async listUsageCounts() {
    const rows = await sql.all<{ id: string; users: number; inquiries: number; calls: number }>(
      `SELECT t.id,
              (SELECT COUNT(*) FROM users u WHERE u.tenant_id = t.id) users,
              (SELECT COUNT(*) FROM inquiries i WHERE i.tenant_id = t.id) inquiries,
              (SELECT COUNT(*) FROM inquiry_calls c JOIN inquiries i ON i.id = c.inquiry_id WHERE i.tenant_id = t.id) calls
       FROM tenants t`,
    );
    return new Map(rows.map(({ id, users, inquiries, calls }) => [id, { users, inquiries, calls }]));
  },
  async insert(tenant) {
    await sql.run('INSERT INTO tenants (id, name, status, created_at) VALUES (?, ?, ?, ?)', [
      tenant.id,
      tenant.name,
      tenant.status,
      tenant.createdAt,
    ]);
  },
});
