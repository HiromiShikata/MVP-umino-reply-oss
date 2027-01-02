export type KnowledgeDocumentStatus = 'draft' | 'published';

export interface KnowledgeDocument {
  readonly id: string;
  readonly tenantId: string;
  readonly organizationId: string | null;
  readonly title: string;
  readonly body: string;
  readonly sourceUrl: string | null;
  readonly status: KnowledgeDocumentStatus;
  readonly updatedAt: string;
  readonly answerAudience?: import('../caller-company/CallerAnswerScope').AnswerAudience;
}
