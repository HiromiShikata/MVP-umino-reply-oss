export const DEFAULT_MONTHLY_ANSWER_LIMIT_YEN = 10_000;

export interface AnswerSpendingLimit {
  readonly tenantId: string;
  readonly monthlyLimitYen: number;
}
