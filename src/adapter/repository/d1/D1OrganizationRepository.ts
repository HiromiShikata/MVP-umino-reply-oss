import type { OrganizationRepository } from '../../../domain/usecase/adapter-interface/repository/OrganizationRepository';
import type { SqlClient } from '../SqlClient';

interface Row {
  id: string;
  tenant_id: string;
  parent_organization_id: string | null;
  name: string;
}
export const d1OrganizationRepository = (sql: SqlClient): OrganizationRepository => ({
  async listByTenant(t) {
    const rows = await sql.all<Row>(
      'SELECT id,tenant_id,parent_organization_id,name FROM organizations WHERE tenant_id = ? ORDER BY name,id',
      [t],
    );
    return rows.map((r) => ({
      id: r.id,
      tenantId: r.tenant_id,
      parentOrganizationId: r.parent_organization_id,
      name: r.name,
    }));
  },
  async findById(id) {
    const r = await sql.first<Row>('SELECT id,tenant_id,parent_organization_id,name FROM organizations WHERE id = ?', [
      id,
    ]);
    return r ? { id: r.id, tenantId: r.tenant_id, parentOrganizationId: r.parent_organization_id, name: r.name } : null;
  },
  async insert(o) {
    await sql.run('INSERT INTO organizations (id,tenant_id,parent_organization_id,name) VALUES (?,?,?,?)', [
      o.id,
      o.tenantId,
      o.parentOrganizationId,
      o.name,
    ]);
    return o;
  },
  async update(o) {
    await sql.run('UPDATE organizations SET name=?, parent_organization_id=? WHERE id=?', [
      o.name,
      o.parentOrganizationId,
      o.id,
    ]);
    return o;
  },
  async remove(id) {
    await sql.run('UPDATE web_widgets SET organization_id = NULL WHERE organization_id = ?', [id]);
    await sql.run('UPDATE phone_lines SET organization_id = NULL WHERE organization_id = ?', [id]);
    await sql.run('DELETE FROM organizations WHERE id=?', [id]);
  },
  async memberCountsByTenant(tenantId) {
    const rows = await sql.all<{ id: string; n: number }>(
      `SELECT uo.organization_id id, COUNT(*) n FROM user_organizations uo
       JOIN organizations o ON o.id = uo.organization_id WHERE o.tenant_id = ? GROUP BY uo.organization_id`,
      [tenantId],
    );
    return new Map(rows.map((row) => [row.id, row.n]));
  },
  async usageCount(id) {
    const values = await Promise.all([
      sql.first<{ n: number }>('SELECT COUNT(*) n FROM organizations WHERE parent_organization_id=?', [id]),
      sql.first<{ n: number }>('SELECT COUNT(*) n FROM user_organizations WHERE organization_id=?', [id]),
      sql.first<{ n: number }>('SELECT COUNT(*) n FROM user_viewable_organizations WHERE organization_id=?', [id]),
      sql.first<{ n: number }>('SELECT COUNT(*) n FROM knowledge_documents WHERE organization_id=?', [id]),
      sql.first<{ n: number }>('SELECT COUNT(*) n FROM inquiries WHERE organization_id=?', [id]),
    ]);
    return {
      childOrganizations: values[0]?.n ?? 0,
      members: values[1]?.n ?? 0,
      viewers: values[2]?.n ?? 0,
      knowledgeDocuments: values[3]?.n ?? 0,
      inquiries: values[4]?.n ?? 0,
    };
  },
});
