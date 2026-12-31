import type { WebWidget } from '../../../domain/entity/web-widget/WebWidget';
import type { WebWidgetRepository } from '../../../domain/usecase/adapter-interface/repository/WebWidgetRepository';
import type { SqlClient } from '../SqlClient';

interface WebWidgetRow {
  id: string;
  tenant_id: string;
  organization_id: string | null;
  site_code: string;
  allowed_origins_json: string;
  accepting_state: WebWidget['acceptingState'];
}

const toWebWidget = (row: WebWidgetRow): WebWidget => ({
  id: row.id,
  tenantId: row.tenant_id,
  organizationId: row.organization_id,
  siteCode: row.site_code,
  allowedOrigins: JSON.parse(row.allowed_origins_json) as string[],
  acceptingState: row.accepting_state,
});

const COLUMNS = 'id, tenant_id, organization_id, site_code, allowed_origins_json, accepting_state';

export const d1WebWidgetRepository = (sql: SqlClient): WebWidgetRepository => ({
  async findBySiteCode(siteCode) {
    const row = await sql.first<WebWidgetRow>(`SELECT ${COLUMNS} FROM web_widgets WHERE site_code = ?`, [siteCode]);
    return row ? toWebWidget(row) : null;
  },
  async findById(webWidgetId) {
    const row = await sql.first<WebWidgetRow>(`SELECT ${COLUMNS} FROM web_widgets WHERE id = ?`, [webWidgetId]);
    return row ? toWebWidget(row) : null;
  },
  async findByTenant(tenantId) {
    const row = await sql.first<WebWidgetRow>(
      `SELECT ${COLUMNS} FROM web_widgets WHERE tenant_id = ? ORDER BY id LIMIT 1`,
      [tenantId],
    );
    return row ? toWebWidget(row) : null;
  },
  async save(widget) {
    await sql.run(
      `INSERT INTO web_widgets (id, tenant_id, organization_id, site_code, allowed_origins_json, accepting_state)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET
         allowed_origins_json = excluded.allowed_origins_json,
         accepting_state = excluded.accepting_state,
         organization_id = excluded.organization_id`,
      [
        widget.id,
        widget.tenantId,
        widget.organizationId,
        widget.siteCode,
        JSON.stringify(widget.allowedOrigins),
        widget.acceptingState,
      ],
    );
  },
});
