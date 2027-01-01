import type { AnswerSpendingLimit } from '../../../entity/answer-spending-limit/AnswerSpendingLimit';
import type { AnswerUsageRecord } from '../../../entity/answer-usage-record/AnswerUsageRecord';

export interface AnswerUsageRepository {
  insert(record: AnswerUsageRecord): Promise<void>;
  sumCostMicroYen(tenantId: string, startIso: string, endIso: string): Promise<number>;
  findSpendingLimit(tenantId: string): Promise<AnswerSpendingLimit | null>;
}
