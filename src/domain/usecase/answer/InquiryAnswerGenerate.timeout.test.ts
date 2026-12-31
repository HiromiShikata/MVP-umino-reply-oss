import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnswerSpendingLimit } from '../../entity/answer-spending-limit/AnswerSpendingLimit';
import type { AnswerUsageRecord } from '../../entity/answer-usage-record/AnswerUsageRecord';
import type { Inquiry } from '../../entity/inquiry/Inquiry';
import type { InquiryHandoff } from '../../entity/inquiry-handoff/InquiryHandoff';
import type { InquiryMessage } from '../../entity/inquiry-message/InquiryMessage';
import type { KnowledgeDocument } from '../../entity/knowledge-document/KnowledgeDocument';
import type { AnswerEngineEvent, AnswerEnginePort, AnswerEngineRequest } from '../adapter-interface/AnswerEnginePort';
import type { AnswerUsageRepository } from '../adapter-interface/repository/AnswerUsageRepository';
import type { KnowledgeDocumentRepository } from '../adapter-interface/repository/KnowledgeDocumentRepository';
import type { VisitorInquiryRepository } from '../adapter-interface/repository/VisitorInquiryRepository';
import {
  ANSWER_TIME_LIMIT_MS,
  HANDOFF_SENTENCE,
  type InquiryAnswerEvent,
  inquiryAnswerGenerate,
} from './InquiryAnswerGenerate';

const TENANT = 'tenant-a';
const INQUIRY = 'inquiry-1';
const NOW = '2026-12-29T01:00:00.000Z';

const doc = (id: string, title: string): KnowledgeDocument => ({
  id,
  tenantId: TENANT,
  organizationId: null,
  title,
  body: `${title}の本文`,
  sourceUrl: null,
  status: 'published',
  updatedAt: NOW,
});

const DOCS = [doc('K01', '会社名と本店'), doc('K06', 'AI の導入の成果コミット')];

const scriptedEngine = (events: AnswerEngineEvent[] | (() => AsyncIterable<AnswerEngineEvent>)) => {
  const requests: AnswerEngineRequest[] = [];
  const engine: AnswerEnginePort = {
    stream(request) {
      requests.push(request);
      if (typeof events === 'function') {
        return events();
      }
      return (async function* () {
        for (const event of events) {
          yield event;
        }
      })();
    },
  };
  return { engine, requests };
};

const stalledEngine = (events: AnswerEngineEvent[]) =>
  scriptedEngine(() =>
    (async function* () {
      for (const event of events) {
        yield event;
      }
      await new Promise<never>(() => undefined);
    })(),
  );

const memory = (options: { limit?: AnswerSpendingLimit | null; spentMicroYen?: number } = {}) => {
  const messages: InquiryMessage[] = [];
  const citations: Array<{ messageId: string; ids: readonly string[] }> = [];
  const handoffs: InquiryHandoff[] = [];
  const statuses: Array<Inquiry['status']> = [];
  const usage: AnswerUsageRecord[] = [];
  const inquiryRepository: VisitorInquiryRepository = {
    findWithVisitorAccess: async () => null,
    insert: async () => undefined,
    updateStatus: async (_id, status) => {
      statuses.push(status);
    },
    insertMessage: async (message) => {
      messages.push(message);
    },
    listRecentMessages: async () => [],
    listMessages: async () => [],
    linkCitations: async (messageId, ids) => {
      citations.push({ messageId, ids });
    },
    findHandoff: async () => null,
    insertHandoff: async (handoff) => {
      handoffs.push(handoff);
    },
    updateHandoffContact: async () => undefined,
  };
  const knowledgeDocumentRepository: KnowledgeDocumentRepository = {
    listPublished: async () => DOCS,
    listByTenant: async () => [],
    findById: async () => null,
    save: async () => undefined,
  };
  const answerUsageRepository: AnswerUsageRepository = {
    insert: async (record) => {
      usage.push(record);
    },
    sumCostMicroYen: async () => options.spentMicroYen ?? 0,
    findSpendingLimit: async () => (options.limit === undefined ? null : options.limit),
  };
  return {
    inquiryRepository,
    knowledgeDocumentRepository,
    answerUsageRepository,
    messages,
    citations,
    handoffs,
    statuses,
    usage,
  };
};

let idCounter = 0;
const runtime = {
  nowIso: () => NOW,
  newId: () => `id-${++idCounter}`,
  newSecret: () => 'secret',
  hashSecret: async (value: string) => value,
};

const run = async (
  store: ReturnType<typeof memory>,
  engine: AnswerEnginePort,
  question = '代表取締役は誰ですか。',
): Promise<InquiryAnswerEvent[]> => {
  const generate = inquiryAnswerGenerate({
    answerEngine: engine,
    inquiryRepository: store.inquiryRepository,
    knowledgeDocumentRepository: store.knowledgeDocumentRepository,
    answerUsageRepository: store.answerUsageRepository,
    runtime,
  });
  const events: InquiryAnswerEvent[] = [];
  for await (const event of generate({ tenantId: TENANT, inquiryId: INQUIRY, question, conversation: [] })) {
    events.push(event);
  }
  return events;
};

const runPastTimeLimit = async (store: ReturnType<typeof memory>, engine: AnswerEnginePort, question?: string) => {
  const pending = run(store, engine, question);
  await vi.advanceTimersByTimeAsync(ANSWER_TIME_LIMIT_MS);
  return pending;
};

const finishedOf = (events: InquiryAnswerEvent[]) => {
  const finished = events.find((event) => event.kind === 'finished');
  if (finished?.kind !== 'finished') {
    throw new Error('no finished event');
  }
  return finished.message;
};

const streamedText = (events: InquiryAnswerEvent[]) =>
  events.map((event) => (event.kind === 'answer-delta' ? event.text : '')).join('');

const usageEvent = { kind: 'completed', usage: { inputTokens: 1200, outputTokens: 100 } } as const;
const citedVerdict = {
  kind: 'verdict',
  verdict: { answered: true, handoff: false, knowledgeDocumentIds: ['K01'] },
} as const;

describe('inquiryAnswerGenerate answer time limit', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(NOW) });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('AC1: ends with a handoff finished event when the engine does not finish within ANSWER_TIME_LIMIT_MS', async () => {
    expect(ANSWER_TIME_LIMIT_MS).toBe(30000);
    const store = memory();
    const { engine } = stalledEngine([citedVerdict]);
    const events = await runPastTimeLimit(store, engine);
    const message = finishedOf(events);
    expect(message.body).toBe(HANDOFF_SENTENCE);
    expect(message.handedOff).toBe(true);
    expect(message.status).toBe('handoff');
    expect(message.citedKnowledgeTitles).toEqual([]);
  });

  it('AC2: replaces partial answer text with the handoff sentence as the final body', async () => {
    const store = memory();
    const { engine } = stalledEngine([citedVerdict, { kind: 'answer-delta', text: '代表取締役は' }]);
    const events = await runPastTimeLimit(store, engine);
    expect(streamedText(events)).toContain('代表取締役は');
    const message = finishedOf(events);
    expect(message.body).toBe(HANDOFF_SENTENCE);
    expect(message.body).not.toContain('代表取締役は');
    expect(message.handedOff).toBe(true);
  });

  it('AC3: stores the inquiry as handoff and inserts a waiting handoff record with reason AI の応答に失敗', async () => {
    const store = memory();
    const { engine } = stalledEngine([citedVerdict]);
    await runPastTimeLimit(store, engine);
    expect(store.statuses).toEqual(['handoff']);
    expect(store.handoffs).toHaveLength(1);
    expect(store.handoffs[0]).toMatchObject({
      inquiryId: INQUIRY,
      status: 'waiting',
      reason: 'AI の応答に失敗',
    });
  });

  it('AC4: leaves an answer that finishes before the limit unchanged', async () => {
    const store = memory();
    const { engine } = scriptedEngine([
      { kind: 'verdict', verdict: { answered: true, handoff: false, knowledgeDocumentIds: ['K01'] } },
      { kind: 'answer-delta', text: '代表取締役は' },
      { kind: 'answer-delta', text: '山田花子です。' },
      usageEvent,
    ]);
    const events = await run(store, engine);
    const message = finishedOf(events);
    expect(message.body).toBe('代表取締役は山田花子です。');
    expect(message.handedOff).toBe(false);
    expect(message.status).toBe('answered');
    expect(message.citedKnowledgeTitles).toEqual(['会社名と本店']);
    expect(store.handoffs).toEqual([]);
  });

  it('AC5: inserts one usage record with non-negative token counts when the engine times out', async () => {
    const store = memory();
    const { engine } = stalledEngine([citedVerdict, { kind: 'answer-delta', text: '代表取締役は' }]);
    await runPastTimeLimit(store, engine);
    expect(store.usage).toHaveLength(1);
    expect(store.usage[0]?.inputTokens).toBeGreaterThanOrEqual(0);
    expect(store.usage[0]?.outputTokens).toBeGreaterThanOrEqual(0);
  });
});
