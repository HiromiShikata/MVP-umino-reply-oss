import type { AnswerSpendingLimit } from '../../../domain/entity/answer-spending-limit/AnswerSpendingLimit';
import type { AnswerUsageRecord } from '../../../domain/entity/answer-usage-record/AnswerUsageRecord';
import type { AnswerUsageRepository } from '../../../domain/usecase/adapter-interface/repository/AnswerUsageRepository';
import type { SqlClient } from '../SqlClient';
import { sumStoredAiCostMicroYen } from './D1AiUsage';

export const d1AnswerUsageRepository = (sql: SqlClient): AnswerUsageRepository => ({
  async insert(record: AnswerUsageRecord) {
    await sql.run(
      'INSERT INTO answer_usage_records (id, tenant_id, inquiry_id, occurred_at, input_tokens, output_tokens, cost_micro_yen) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [
        record.id,
        record.tenantId,
        record.inquiryId,
        record.occurredAt,
        record.inputTokens,
        record.outputTokens,
        record.costMicroYen,
      ],
    );
  },
  sumCostMicroYen: (tenantId, startIso, endIso) => sumStoredAiCostMicroYen(sql, tenantId, startIso, endIso),
  async findSpendingLimit(tenantId) {
    const row = await sql.first<{ ai_monthly_limit_yen: number }>(
      'SELECT ai_monthly_limit_yen FROM tenants WHERE id = ?',
      [tenantId],
    );
    if (row === null) {
      return null;
    }
    const limit: AnswerSpendingLimit = { tenantId, monthlyLimitYen: row.ai_monthly_limit_yen };
    return limit;
  },
});
