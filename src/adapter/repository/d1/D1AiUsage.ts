import type { SqlClient } from '../SqlClient';

export const sumStoredAiCostMicroYen = async (
  sql: SqlClient,
  tenantId: string,
  fromIso: string,
  toIso: string,
): Promise<number> => {
  const row = await sql.first<{ total: number }>(
    `SELECT COALESCE(SUM(cost_micro_yen), 0) AS total FROM (
       SELECT cost_micro_yen FROM ai_usage_records WHERE tenant_id = ? AND occurred_at >= ? AND occurred_at < ?
       UNION ALL
       SELECT cost_micro_yen FROM answer_usage_records WHERE tenant_id = ? AND occurred_at >= ? AND occurred_at < ?
     )`,
    [tenantId, fromIso, toIso, tenantId, fromIso, toIso],
  );
  return row?.total ?? 0;
};
