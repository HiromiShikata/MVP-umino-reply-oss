import type { CallerCompanyRepository } from '../../../domain/usecase/adapter-interface/repository/CallerCompanyRepository';
import type { SqlClient } from '../SqlClient';
export const d1CallerCompanyRepository = (sql: SqlClient): CallerCompanyRepository => ({
  async listByTenant(tenantId) {
    const rows = await sql.all<{
      id: string;
      tenant_id: string;
      name: string;
      industry_id: string | null;
      updated_at: string;
    }>(
      'SELECT id, tenant_id, name, industry_id, updated_at FROM caller_companies WHERE tenant_id = ? ORDER BY name, id',
      [tenantId],
    );
    return Promise.all(
      rows.map(async (row) => ({
        id: row.id,
        tenantId: row.tenant_id,
        name: row.name,
        industryId: row.industry_id,
        updatedAt: row.updated_at,
        phoneNumbers: (
          await sql.all<{ phone_number: string }>(
            'SELECT phone_number FROM caller_company_phone_numbers WHERE caller_company_id = ? ORDER BY id',
            [row.id],
          )
        ).map((p) => p.phone_number),
      })),
    );
  },
  async findById(tenantId, id) {
    return (await this.listByTenant(tenantId)).find((company) => company.id === id) ?? null;
  },
  async findByPhoneNumber(tenantId, phoneNumber) {
    const row = await sql.first<{ caller_company_id: string }>(
      'SELECT caller_company_id FROM caller_company_phone_numbers WHERE tenant_id = ? AND phone_number = ?',
      [tenantId, phoneNumber],
    );
    return row === null ? null : this.findById(tenantId, row.caller_company_id);
  },
  async findByName(tenantId, name) {
    return (await this.listByTenant(tenantId)).find((company) => company.name === name) ?? null;
  },
  async save(company) {
    await sql.run(
      'INSERT INTO caller_companies (id, tenant_id, name, industry_id, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, industry_id = excluded.industry_id, updated_at = excluded.updated_at',
      [company.id, company.tenantId, company.name, company.industryId, company.updatedAt],
    );
    await sql.run('DELETE FROM caller_company_phone_numbers WHERE caller_company_id = ?', [company.id]);
    for (const phoneNumber of company.phoneNumbers)
      await sql.run(
        'INSERT INTO caller_company_phone_numbers (id, tenant_id, caller_company_id, phone_number) VALUES (?, ?, ?, ?)',
        [crypto.randomUUID(), company.tenantId, company.id, phoneNumber],
      );
  },
  async remove(tenantId, id) {
    await sql.run('DELETE FROM caller_companies WHERE tenant_id = ? AND id = ?', [tenantId, id]);
  },
});
