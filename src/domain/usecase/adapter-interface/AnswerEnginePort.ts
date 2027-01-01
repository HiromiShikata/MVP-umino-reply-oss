export interface AnswerSourceDocument {
  readonly id: string;
  readonly title: string;
  readonly body: string;
}

export interface AnswerConversationTurn {
  readonly sender: 'visitor' | 'ai' | 'staff';
  readonly body: string;
}

export interface AnswerEngineRequest {
  readonly companyName?: string;
  readonly question: string;
  readonly documents: readonly AnswerSourceDocument[];
  readonly conversation: readonly AnswerConversationTurn[];
}

export interface AnswerEngineVerdict {
  readonly answered: boolean;
  readonly handoff: boolean;
  readonly knowledgeDocumentIds: readonly string[];
}

export interface AnswerEngineUsage {
  readonly inputTokens: number;
  readonly outputTokens: number;
}

export type AnswerEngineEvent =
  | { readonly kind: 'verdict'; readonly verdict: AnswerEngineVerdict }
  | { readonly kind: 'answer-delta'; readonly text: string }
  | { readonly kind: 'completed'; readonly usage: AnswerEngineUsage };

export interface AnswerEnginePort {
  stream(request: AnswerEngineRequest): AsyncIterable<AnswerEngineEvent>;
}
