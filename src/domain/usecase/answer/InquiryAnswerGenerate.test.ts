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
import { HANDOFF_SENTENCE, type InquiryAnswerEvent, inquiryAnswerGenerate } from './InquiryAnswerGenerate';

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

describe('inquiryAnswerGenerate', () => {
  it('does not pass caller company or industry documents to the web answer engine', async () => {
    const store = memory();
    const everyone = DOCS[0];
    const baseDocument = DOCS[1];
    if (everyone === undefined || baseDocument === undefined) throw new Error('test documents are incomplete');
    const limitedCompany = {
      ...baseDocument,
      id: 'limited-company',
      answerAudience: { kind: 'caller_companies' as const, callerCompanyIds: ['fictional-company'] },
    };
    const limitedIndustry = {
      ...baseDocument,
      id: 'limited-industry',
      answerAudience: {
        kind: 'industries' as const,
        industryIds: ['fictional-industry'],
        answersToClaimedIndustry: true,
      },
    };
    store.knowledgeDocumentRepository.listPublished = async () => [everyone, limitedCompany, limitedIndustry];
    const { engine, requests } = scriptedEngine([
      { kind: 'verdict', verdict: { answered: false, handoff: true, knowledgeDocumentIds: [] } },
      usageEvent,
    ]);
    await run(store, engine);
    expect(requests[0]?.documents.map((document) => document.id)).toEqual([everyone.id]);
  });

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('streams the answer and cites the documents it used when the documents answer the question', async () => {
    const store = memory();
    const { engine, requests } = scriptedEngine([
      { kind: 'verdict', verdict: { answered: true, handoff: false, knowledgeDocumentIds: ['K01'] } },
      { kind: 'answer-delta', text: '代表取締役は' },
      { kind: 'answer-delta', text: '山田花子です。' },
      usageEvent,
    ]);
    const events = await run(store, engine);
    expect(requests[0]?.documents.map((d) => d.id)).toEqual(['K01', 'K06']);
    expect(streamedText(events)).toBe('代表取締役は山田花子です。');
    const message = finishedOf(events);
    expect(message.status).toBe('answered');
    expect(message.handedOff).toBe(false);
    expect(message.body).toBe('代表取締役は山田花子です。');
    expect(message.citedKnowledgeTitles).toEqual(['会社名と本店']);
    expect(store.citations).toEqual([{ messageId: message.id, ids: ['K01'] }]);
    expect(store.handoffs).toEqual([]);
    expect(store.statuses).toEqual(['answered']);
  });

  it('records token usage and its cost for every answer call', async () => {
    const store = memory();
    const { engine } = scriptedEngine([
      { kind: 'verdict', verdict: { answered: true, handoff: false, knowledgeDocumentIds: ['K01'] } },
      { kind: 'answer-delta', text: '山田花子です。' },
      usageEvent,
    ]);
    await run(store, engine);
    expect(store.usage).toHaveLength(1);
    expect(store.usage[0]).toMatchObject({
      tenantId: TENANT,
      inquiryId: INQUIRY,
      inputTokens: 1200,
      outputTokens: 100,
    });
    expect(store.usage[0]?.costMicroYen).toBe(1200 * 15 + 100 * 75);
  });

  it('gives the known part and then the handoff sentence when the documents answer only part of the question', async () => {
    const store = memory();
    const { engine } = scriptedEngine([
      { kind: 'verdict', verdict: { answered: true, handoff: true, knowledgeDocumentIds: ['K06'] } },
      { kind: 'answer-delta', text: '主要マイルストーン未達時は30%返金の請求ができます。' },
      usageEvent,
    ]);
    const events = await run(store, engine, '主要マイルストーン未達時の返金条件を教えてください。');
    const message = finishedOf(events);
    expect(message.status).toBe('handoff');
    expect(message.handedOff).toBe(true);
    expect(message.body).toBe(`主要マイルストーン未達時は30%返金の請求ができます。\n${HANDOFF_SENTENCE}`);
    expect(streamedText(events)).toBe(message.body);
    expect(message.citedKnowledgeTitles).toEqual(['AI の導入の成果コミット']);
    expect(store.handoffs).toHaveLength(1);
    expect(store.handoffs[0]).toMatchObject({
      inquiryId: INQUIRY,
      status: 'waiting',
      contactEmail: null,
      contactPhone: null,
    });
    expect(store.statuses).toEqual(['handoff']);
  });

  it('hands off with exactly the handoff sentence and no answer when the documents do not answer', async () => {
    const store = memory();
    const { engine } = scriptedEngine([
      { kind: 'verdict', verdict: { answered: false, handoff: true, knowledgeDocumentIds: [] } },
      { kind: 'answer-delta', text: '担当者におつなぎします' },
      usageEvent,
    ]);
    const events = await run(store, engine, '海外に拠点はありますか。');
    const message = finishedOf(events);
    expect(message.body).toBe(HANDOFF_SENTENCE);
    expect(streamedText(events)).toBe(HANDOFF_SENTENCE);
    expect(message.citedKnowledgeTitles).toEqual([]);
    expect(store.citations).toEqual([]);
    expect(store.handoffs).toHaveLength(1);
  });

  it.each([
    {
      name: 'a cited id that the tenant does not publish',
      verdict: { answered: true, handoff: false, knowledgeDocumentIds: ['K99'] },
    },
    {
      name: 'answered without any citation',
      verdict: { answered: true, handoff: false, knowledgeDocumentIds: [] },
    },
    {
      name: 'not answered but citing a document',
      verdict: { answered: false, handoff: true, knowledgeDocumentIds: ['K01'] },
    },
  ])('hands off and streams no answer text for $name', async ({ verdict }) => {
    const store = memory();
    const { engine } = scriptedEngine([
      { kind: 'verdict', verdict },
      { kind: 'answer-delta', text: '根拠のない答え' },
      usageEvent,
    ]);
    const events = await run(store, engine);
    const message = finishedOf(events);
    expect(message.body).toBe(HANDOFF_SENTENCE);
    expect(streamedText(events)).not.toContain('根拠のない答え');
    expect(store.citations).toEqual([]);
    expect(store.handoffs).toHaveLength(1);
    expect(store.usage).toHaveLength(1);
  });

  it('does not call the engine and hands off when the tenant has reached its monthly limit', async () => {
    const store = memory({ spentMicroYen: 10_000 * 1_000_000 });
    const engine = scriptedEngine([]).engine;
    const spy = vi.spyOn(engine, 'stream');
    const events = await run(store, engine);
    expect(spy).not.toHaveBeenCalled();
    expect(finishedOf(events).body).toBe(HANDOFF_SENTENCE);
    expect(store.usage).toEqual([]);
    expect(store.handoffs).toHaveLength(1);
  });

  it("uses the tenant's own limit when one is stored", async () => {
    const store = memory({ limit: { tenantId: TENANT, monthlyLimitYen: 5 }, spentMicroYen: 5 * 1_000_000 });
    const { engine, requests } = scriptedEngine([]);
    await run(store, engine);
    expect(requests).toEqual([]);
  });

  it('calls the engine while the spend is below the limit', async () => {
    const store = memory({ spentMicroYen: 9_999 * 1_000_000 });
    const { engine, requests } = scriptedEngine([
      { kind: 'verdict', verdict: { answered: true, handoff: false, knowledgeDocumentIds: ['K01'] } },
      { kind: 'answer-delta', text: '山田花子です。' },
      usageEvent,
    ]);
    await run(store, engine);
    expect(requests).toHaveLength(1);
  });

  it('hands off, logs the error and records estimated usage when the engine fails', async () => {
    const store = memory();
    const { engine } = scriptedEngine(async function* () {
      yield { kind: 'verdict', verdict: { answered: true, handoff: false, knowledgeDocumentIds: ['K01'] } } as const;
      throw new Error('upstream 500');
    });
    const events = await run(store, engine);
    expect(finishedOf(events).body).toBe(HANDOFF_SENTENCE);
    expect(store.handoffs[0]?.reason).toBe('AI の応答に失敗');
    expect(store.usage).toHaveLength(1);
    expect(store.usage[0]?.inputTokens).toBeGreaterThan(0);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('upstream 500'));
  });
});
