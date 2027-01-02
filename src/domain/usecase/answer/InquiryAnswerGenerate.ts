import { DEFAULT_MONTHLY_ANSWER_LIMIT_YEN } from '../../entity/answer-spending-limit/AnswerSpendingLimit';
import type { InquiryHandoff } from '../../entity/inquiry-handoff/InquiryHandoff';
import type { InquiryMessage } from '../../entity/inquiry-message/InquiryMessage';
import { answerCostMicroYen } from '../../policy/AnswerCost';
import { japanCalendarMonth } from '../../policy/JapanCalendarMonth';
import type {
  AnswerConversationTurn,
  AnswerEngineEvent,
  AnswerEnginePort,
  AnswerEngineUsage,
  AnswerEngineVerdict,
  AnswerSourceDocument,
} from '../adapter-interface/AnswerEnginePort';
import type { InquiryHandoffNotifier } from '../adapter-interface/InquiryHandoffNotifier';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AnswerUsageRepository } from '../adapter-interface/repository/AnswerUsageRepository';
import type { KnowledgeDocumentRepository } from '../adapter-interface/repository/KnowledgeDocumentRepository';
import type { VisitorInquiryRepository } from '../adapter-interface/repository/VisitorInquiryRepository';
import { inquiryHandoffStoredNotify } from '../visitor/InquiryHandoffStoredNotify';

export const HANDOFF_SENTENCE = '担当者からご連絡します。メールアドレスか電話番号をお聞かせください。';

export const ANSWER_TIME_LIMIT_MS = 30_000;

const TIMED_OUT = Symbol('answer-timed-out');

const nextWithin = async <T, R>(
  calls: AsyncGenerator<T, R, void>,
  deadline: number,
): Promise<IteratorResult<T, R> | typeof TIMED_OUT> => {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const limit = new Promise<typeof TIMED_OUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), Math.max(0, deadline - Date.now()));
  });
  try {
    return await Promise.race([calls.next(), limit]);
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
};

const ESTIMATED_CHARACTERS_PER_TOKEN = 1.5;

export interface InquiryAnswerDependencies {
  readonly answerEngine: AnswerEnginePort;
  readonly inquiryRepository: VisitorInquiryRepository;
  readonly knowledgeDocumentRepository: KnowledgeDocumentRepository;
  readonly answerUsageRepository: AnswerUsageRepository;
  readonly runtime: RuntimePort;
  readonly inquiryHandoffNotifier?: InquiryHandoffNotifier;
}

export interface InquiryAnswerInput {
  readonly tenantId: string;
  readonly companyName?: string;
  readonly inquiryId: string;
  readonly question: string;
  readonly conversation: readonly AnswerConversationTurn[];
}

export interface InquiryAnswerMessage {
  readonly id: string;
  readonly body: string;
  readonly status: 'answered' | 'handoff';
  readonly handedOff: boolean;
  readonly citedKnowledgeTitles: readonly string[];
  readonly createdAt: string;
}

export type InquiryAnswerEvent =
  | { readonly kind: 'answer-delta'; readonly text: string }
  | { readonly kind: 'finished'; readonly message: InquiryAnswerMessage };

type HandoffReason = '回答情報で答えられない' | '根拠の検証に失敗' | '月の上限に到達' | 'AI の応答に失敗';

type Outcome =
  | { readonly kind: 'answer'; readonly text: string; readonly handoff: boolean; readonly citedIds: readonly string[] }
  | { readonly kind: 'handoff'; readonly reason: HandoffReason };

export const inquiryAnswerGenerate =
  (deps: InquiryAnswerDependencies) =>
  (input: InquiryAnswerInput): AsyncGenerator<InquiryAnswerEvent, void, void> =>
    generate(deps, input);

async function* generate(
  deps: InquiryAnswerDependencies,
  input: InquiryAnswerInput,
): AsyncGenerator<InquiryAnswerEvent, void, void> {
  const now = deps.runtime.nowIso();
  const documents = (await deps.knowledgeDocumentRepository.listPublished(input.tenantId)).filter(
    (document) => document.answerAudience?.kind === undefined || document.answerAudience.kind === 'everyone',
  );
  const documentsById = new Map(documents.map((document) => [document.id, document]));
  const engineDocuments: AnswerSourceDocument[] = documents.map((document) => ({
    id: document.id,
    title: document.title,
    body: document.body,
  }));

  const limit = await deps.answerUsageRepository.findSpendingLimit(input.tenantId);
  const limitYen = limit?.monthlyLimitYen ?? DEFAULT_MONTHLY_ANSWER_LIMIT_YEN;
  const range = japanCalendarMonth(now);
  const spentMicroYen = await deps.answerUsageRepository.sumCostMicroYen(input.tenantId, range.fromIso, range.toIso);

  let outcome: Outcome;
  let emitted = '';
  if (spentMicroYen >= limitYen * 1_000_000) {
    outcome = { kind: 'handoff', reason: '月の上限に到達' };
  } else {
    const calls = callEngine(deps, input, engineDocuments);
    const deadline = Date.now() + ANSWER_TIME_LIMIT_MS;
    let step = await nextWithin(calls, deadline);
    while (step !== TIMED_OUT && step.done !== true) {
      emitted += step.value.text;
      yield { kind: 'answer-delta', text: step.value.text };
      step = await nextWithin(calls, deadline);
    }
    if (step === TIMED_OUT) {
      outcome = { kind: 'handoff', reason: 'AI の応答に失敗' };
      await recordUsage(deps, input, estimatedUsage(input, engineDocuments, emitted), now);
    } else {
      outcome = step.value.outcome;
      await recordUsage(deps, input, step.value.usage, now);
    }
  }

  const body = finalBody(outcome);
  const citedIds = outcome.kind === 'answer' ? outcome.citedIds : [];
  const handedOff = outcome.kind === 'handoff' || outcome.handoff;
  if (body.startsWith(emitted) && body.length > emitted.length) {
    yield { kind: 'answer-delta', text: body.slice(emitted.length) };
  }

  const message: InquiryMessage = {
    id: deps.runtime.newId(),
    inquiryId: input.inquiryId,
    sender: 'ai',
    body,
    createdAt: now,
  };
  await deps.inquiryRepository.insertMessage(message);
  if (citedIds.length > 0) {
    await deps.inquiryRepository.linkCitations(message.id, citedIds);
  }
  if (handedOff) {
    await deps.inquiryRepository.updateStatus(input.inquiryId, 'handoff');
    const reason = outcome.kind === 'handoff' ? outcome.reason : '回答情報で答えられない';
    const handoff = await handoffFor(deps, input.inquiryId, reason);
    if (handoff !== null) {
      await deps.inquiryRepository.insertHandoff(handoff);
      await inquiryHandoffStoredNotify(deps.inquiryHandoffNotifier ?? null, {
        tenantId: input.tenantId,
        inquiryId: input.inquiryId,
      });
    }
  } else {
    await deps.inquiryRepository.updateStatus(input.inquiryId, 'answered');
  }

  yield {
    kind: 'finished',
    message: {
      id: message.id,
      body,
      status: handedOff ? 'handoff' : 'answered',
      handedOff,
      citedKnowledgeTitles: citedIds.map((id) => documentsById.get(id)?.title ?? ''),
      createdAt: now,
    },
  };
}

async function* callEngine(
  deps: InquiryAnswerDependencies,
  input: InquiryAnswerInput,
  documents: readonly AnswerSourceDocument[],
): AsyncGenerator<{ readonly text: string }, { outcome: Outcome; usage: AnswerEngineUsage }, void> {
  const documentIds = new Set(documents.map((document) => document.id));
  let verdict: AnswerEngineVerdict | null = null;
  let answerText = '';
  let usage: AnswerEngineUsage | null = null;
  try {
    for await (const event of deps.answerEngine.stream({
      companyName: input.companyName,
      question: input.question,
      documents,
      conversation: input.conversation,
    })) {
      const step = handleEvent(event, documentIds, verdict);
      if (step.verdict !== undefined) {
        verdict = step.verdict;
      }
      if (step.invalid) {
        return {
          outcome: { kind: 'handoff', reason: '根拠の検証に失敗' },
          usage: usage ?? estimatedUsage(input, documents, answerText),
        };
      }
      if (step.usage !== undefined) {
        usage = step.usage;
      }
      if (step.delta !== undefined && verdict?.answered === true) {
        answerText += step.delta;
        yield { text: step.delta };
      }
    }
  } catch (error) {
    console.error(`answer engine failed: ${error instanceof Error ? error.message : String(error)}`);
    return {
      outcome: { kind: 'handoff', reason: 'AI の応答に失敗' },
      usage: usage ?? estimatedUsage(input, documents, answerText),
    };
  }
  if (verdict === null) {
    return {
      outcome: { kind: 'handoff', reason: '根拠の検証に失敗' },
      usage: usage ?? estimatedUsage(input, documents, answerText),
    };
  }
  const outcome = decideOutcome(verdict, answerText);
  return { outcome, usage: usage ?? estimatedUsage(input, documents, answerText) };
}

const handleEvent = (
  event: AnswerEngineEvent,
  documentIds: ReadonlySet<string>,
  verdict: AnswerEngineVerdict | null,
): { verdict?: AnswerEngineVerdict; invalid?: boolean; delta?: string; usage?: AnswerEngineUsage } => {
  if (event.kind === 'verdict') {
    return isCitationValid(event.verdict, documentIds) ? { verdict: event.verdict } : { invalid: true };
  }
  if (event.kind === 'answer-delta') {
    return verdict === null ? { invalid: true } : { delta: event.text };
  }
  return { usage: event.usage };
};

export const isCitationValid = (verdict: AnswerEngineVerdict, documentIds: ReadonlySet<string>): boolean => {
  const ids = verdict.knowledgeDocumentIds;
  if (!ids.every((id) => documentIds.has(id)) || new Set(ids).size !== ids.length) {
    return false;
  }
  if (verdict.answered) {
    return ids.length > 0;
  }
  return ids.length === 0;
};

const decideOutcome = (verdict: AnswerEngineVerdict, answerText: string): Outcome => {
  if (!verdict.answered || answerText.trim() === '') {
    return { kind: 'handoff', reason: '回答情報で答えられない' };
  }
  return { kind: 'answer', text: answerText, handoff: verdict.handoff, citedIds: verdict.knowledgeDocumentIds };
};

const finalBody = (outcome: Outcome): string => {
  if (outcome.kind === 'handoff') {
    return HANDOFF_SENTENCE;
  }
  return outcome.handoff ? `${outcome.text}\n${HANDOFF_SENTENCE}` : outcome.text;
};

const estimatedUsage = (
  input: InquiryAnswerInput,
  documents: readonly AnswerSourceDocument[],
  answerText: string,
): AnswerEngineUsage => {
  const inputCharacters = input.question.length + documents.reduce((sum, document) => sum + document.body.length, 0);
  return {
    inputTokens: Math.ceil(inputCharacters / ESTIMATED_CHARACTERS_PER_TOKEN),
    outputTokens: Math.ceil(answerText.length / ESTIMATED_CHARACTERS_PER_TOKEN),
  };
};

const recordUsage = async (
  deps: InquiryAnswerDependencies,
  input: InquiryAnswerInput,
  usage: AnswerEngineUsage,
  now: string,
): Promise<void> => {
  await deps.answerUsageRepository.insert({
    id: deps.runtime.newId(),
    tenantId: input.tenantId,
    inquiryId: input.inquiryId,
    occurredAt: now,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    costMicroYen: answerCostMicroYen(usage),
  });
};

const handoffFor = async (
  deps: InquiryAnswerDependencies,
  inquiryId: string,
  reason: HandoffReason,
): Promise<InquiryHandoff | null> => {
  const existing = await deps.inquiryRepository.findHandoff(inquiryId);
  if (existing !== null) {
    return null;
  }
  return {
    id: deps.runtime.newId(),
    inquiryId,
    reason,
    contactName: null,
    contactEmail: null,
    contactPhone: null,
    status: 'waiting',
  };
};
