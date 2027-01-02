import type { KnowledgeDocumentSummary, KnowledgeDocumentWriteRequest } from '../../../../src/contract/v1/dto';

export interface KnowledgeDocumentDraft {
  readonly title: string;
  readonly body: string;
  readonly sourceUrl: string;
  readonly organizationId: string | null;
  readonly answerAudience: NonNullable<KnowledgeDocumentSummary['answerAudience']>;
}

export const EMPTY_KNOWLEDGE_DOCUMENT_DRAFT: KnowledgeDocumentDraft = {
  title: '',
  body: '',
  sourceUrl: '',
  organizationId: null,
  answerAudience: { kind: 'everyone' },
};

export const draftFromDocument = (document: KnowledgeDocumentSummary): KnowledgeDocumentDraft => ({
  title: document.title,
  body: document.body,
  sourceUrl: document.sourceUrl ?? '',
  organizationId: document.organizationId,
  answerAudience: document.answerAudience ?? { kind: 'everyone' },
});

export const requestFromDraft = (draft: KnowledgeDocumentDraft): KnowledgeDocumentWriteRequest => ({
  title: draft.title,
  body: draft.body,
  organizationId: draft.organizationId,
  sourceUrl: draft.sourceUrl.trim() === '' ? null : draft.sourceUrl.trim(),
  answerAudience: draft.answerAudience,
});
