export interface AnswerUsageRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly inquiryId: string;
  readonly occurredAt: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly costMicroYen: number;
}
