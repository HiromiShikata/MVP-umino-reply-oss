import type { SQLInputValue } from 'node:sqlite';
import { describe, expect, it, vi } from 'vitest';
import { createFixtureDatabase } from '../rest/testing/AppFixture';

const { mockedConnectOpenAiRealtime, mockedCallerPhoneNumber, mockedPublishedDocuments, mockedUnreleasedDocuments } =
  vi.hoisted(() => ({
    mockedConnectOpenAiRealtime: vi.fn(),
    mockedCallerPhoneNumber: vi.fn(),
    mockedPublishedDocuments: vi.fn(),
    mockedUnreleasedDocuments: vi.fn(),
  }));

vi.mock('../../realtime/OpenAiRealtimeConnection', async () => {
  const actual = await vi.importActual<typeof import('../../realtime/OpenAiRealtimeConnection')>(
    '../../realtime/OpenAiRealtimeConnection',
  );
  return { ...actual, connectOpenAiRealtime: mockedConnectOpenAiRealtime };
});
vi.mock('../../repository/d1/D1PhoneLineRepository', () => ({
  d1PhoneLineRepository: () => ({
    findByInquiryId: async () => ({
      id: 'line-1',
      tenantId: 'tenant-sample-kobo',
      receptionHours: { open: '00:00', close: '23:59' },
      outOfHoursGuidance: '受付時間外です。',
    }),
    findByTenant: async () => null,
  }),
}));
vi.mock('../../repository/d1/D1InquiryCallRepository', () => ({
  d1InquiryCallRepository: () => ({ findCallerPhoneNumber: mockedCallerPhoneNumber }),
}));
vi.mock('../../repository/d1/D1KnowledgeDocumentRepository', () => ({
  d1KnowledgeDocumentRepository: () => ({ listByTenant: mockedPublishedDocuments }),
}));
vi.mock('../../repository/d1/D1PublishedKnowledgeRepository', () => ({
  d1PublishedKnowledgeRepository: () => ({ listPublished: mockedUnreleasedDocuments }),
}));
vi.mock('../../repository/d1/D1BotProfileRepository', () => ({
  d1BotProfileRepository: () => ({ findByTenantId: async () => ({ companyName: '会社' }) }),
}));
vi.mock('../../repository/d1/D1TenantSettingsRepository', () => ({
  d1TenantSettingsRepository: () => ({ findByTenant: async () => ({ companyName: '会社' }) }),
}));

mockedPublishedDocuments.mockResolvedValue([]);
mockedUnreleasedDocuments.mockResolvedValue([]);

const { InquiryCallSessionDurableObject } = await import('./InquiryCallSessionDurableObject');

const createD1Database = (database: import('node:sqlite').DatabaseSync): D1Database =>
  ({
    prepare(sql: string) {
      return {
        bind(...parameters: SQLInputValue[]) {
          return {
            async all<T>() {
              return { results: database.prepare(sql).all(...parameters) as T[] };
            },
            async first<T>() {
              return (database.prepare(sql).get(...parameters) as T | undefined) ?? null;
            },
            async run() {
              database.prepare(sql).run(...parameters);
              return { success: true, meta: {} };
            },
          };
        },
      };
    },
  }) as unknown as D1Database;

describe('InquiryCallSessionDurableObject AI connection failures', () => {
  it('counts an AI answer failure and returns 502 without an immediate mail', async () => {
    const { db } = await createFixtureDatabase();
    mockedConnectOpenAiRealtime.mockRejectedValueOnce(new Error('realtime provider private failure'));
    const object = new InquiryCallSessionDurableObject({} as DurableObjectState, {
      DB: createD1Database(db),
      RECORDINGS: {} as R2Bucket,
      INQUIRY_CALL_SESSION: {} as DurableObjectNamespace,
      TWILIO_AUTH_TOKEN: 'token',
      PUBLIC_BASE_URL: 'https://reply.example.test',
      OPENAI_API_KEY: 'key',
    });

    const response = await object.fetch(
      new Request('https://reply.example.test/api/phone/twilio/media/inquiry-1/token', {
        headers: { Upgrade: 'websocket' },
      }),
    );

    expect(response.status).toBe(502);
    expect(db.prepare('SELECT kind, count, sent FROM operator_error_digest').all()).toEqual([
      { kind: 'AI answer failed', count: 1, sent: 0 },
    ]);
    expect(db.prepare('SELECT COUNT(*) AS count FROM mail_outbox').get()).toMatchObject({ count: 0 });
  });
});

class RealtimeSocketFake {
  readonly sent: Array<Record<string, unknown>> = [];
  private handler: ((event: MessageEvent) => void) | null = null;

  send(raw: string): void {
    this.sent.push(JSON.parse(raw) as Record<string, unknown>);
  }

  addEventListener(_type: string, handler: (event: MessageEvent) => void): void {
    this.handler = handler;
  }

  accept(): void {}
  close(): void {}

  emit(event: Record<string, unknown>): void {
    this.handler?.({ data: JSON.stringify(event) } as MessageEvent);
  }
}

class WebSocketPairFake {
  readonly 0 = { accept: vi.fn(), addEventListener: vi.fn(), close: vi.fn() };
  readonly 1 = this[0];
}

const documents = [
  {
    id: 'doc-everyone',
    tenantId: 'tenant-sample-kobo',
    title: '公開案内',
    body: '公開本文',
    status: 'published' as const,
    answerAudience: { kind: 'everyone' as const },
  },
  {
    id: 'doc-company-a',
    tenantId: 'tenant-sample-kobo',
    title: '会社A案内',
    body: '会社A本文',
    status: 'published' as const,
    answerAudience: { kind: 'caller_companies' as const, callerCompanyIds: ['company-a'] },
  },
  {
    id: 'doc-industry-a',
    tenantId: 'tenant-sample-kobo',
    title: '業種A案内',
    body: '業種A本文',
    status: 'published' as const,
    answerAudience: { kind: 'industries' as const, industryIds: ['industry-a'], answersToClaimedIndustry: true },
  },
] as const;

const sessionUpdateOf = (socket: RealtimeSocketFake, index = 0) =>
  socket.sent.filter((event) => event.type === 'session.update')[index] as {
    session: {
      instructions: string;
      tools: Array<{ name: string; parameters?: { properties?: { industryName?: { enum?: string[] } } } }>;
    };
  };

const createDurableObject = async (
  phoneReceptionState: 'released' | 'unreleased',
  callerPhoneNumber: string | null,
) => {
  const realtimeSocket = new RealtimeSocketFake();
  mockedConnectOpenAiRealtime.mockResolvedValueOnce(realtimeSocket);
  mockedCallerPhoneNumber.mockResolvedValueOnce(callerPhoneNumber);
  mockedPublishedDocuments.mockResolvedValueOnce(documents);
  mockedUnreleasedDocuments.mockResolvedValueOnce([documents[0]]);
  const Pair = WebSocketPairFake;
  (globalThis as typeof globalThis & { WebSocketPair: typeof Pair }).WebSocketPair = Pair;
  const NativeResponse = globalThis.Response;
  class ResponseFake {
    readonly status = 101;
    readonly webSocket = new Pair()[0];
    constructor(_body: unknown, _init: unknown) {}
  }
  (globalThis as unknown as { Response: typeof ResponseFake }).Response = ResponseFake;
  const { db } = await createFixtureDatabase();
  db.exec(
    "INSERT INTO industries (id, tenant_id, name) VALUES ('industry-a', 'tenant-sample-kobo', '業種A'); INSERT INTO caller_companies (id, tenant_id, name, industry_id, updated_at) VALUES ('company-a', 'tenant-sample-kobo', '会社A', 'industry-a', '2026-12-28T00:00:00.000Z'); INSERT INTO caller_company_phone_numbers (id, tenant_id, caller_company_id, phone_number) VALUES ('phone-a', 'tenant-sample-kobo', 'company-a', '+81312340000');",
  );
  try {
    const object = new InquiryCallSessionDurableObject({} as DurableObjectState, {
      DB: createD1Database(db),
      RECORDINGS: {} as R2Bucket,
      INQUIRY_CALL_SESSION: {} as DurableObjectNamespace,
      TWILIO_AUTH_TOKEN: 'token',
      PUBLIC_BASE_URL: 'https://reply.example.test',
      OPENAI_API_KEY: 'key',
      PHONE_RECEPTION_STATE: phoneReceptionState,
    });
    await object.fetch(
      new Request('https://reply.example.test/api/phone/twilio/media/inquiry-1/token', {
        headers: { Upgrade: 'websocket' },
      }),
    );
  } finally {
    globalThis.Response = NativeResponse;
  }
  return { realtimeSocket };
};

describe('InquiryCallSessionDurableObject document audience', () => {
  it('includes the caller company document for a registered caller', async () => {
    const { realtimeSocket } = await createDurableObject('released', '+81312340000');
    expect(sessionUpdateOf(realtimeSocket).session.instructions).toContain('会社A本文');
  });

  it('includes only everyone and declares claimable industry names for an unregistered caller', async () => {
    const { realtimeSocket } = await createDurableObject('released', '+81399990000');
    const update = sessionUpdateOf(realtimeSocket);
    expect(update.session.instructions).toContain('公開本文');
    expect(update.session.instructions).not.toContain('会社A本文');
    expect(update.session.instructions).not.toContain('業種A本文');
    expect(
      update.session.tools.find((tool) => tool.name === 'declare_industry')?.parameters?.properties?.industryName?.enum,
    ).toEqual(['業種A']);
  });

  it('does not declare an industry when no claimable document exists', async () => {
    const original = mockedPublishedDocuments.getMockImplementation();
    mockedPublishedDocuments.mockResolvedValueOnce([
      documents[0],
      { ...documents[2], answerAudience: { ...documents[2].answerAudience, answersToClaimedIndustry: false } },
    ]);
    const { realtimeSocket } = await createDurableObject('released', '+81399990000');
    expect(sessionUpdateOf(realtimeSocket).session.tools.some((tool) => tool.name === 'declare_industry')).toBe(false);
    if (original) mockedPublishedDocuments.mockImplementation(original);
  });

  it('accepts grounding for a document after the caller declares its industry', async () => {
    const { realtimeSocket } = await createDurableObject('released', null);
    realtimeSocket.emit({
      type: 'response.function_call_arguments.done',
      name: 'declare_industry',
      call_id: 'declare-1',
      arguments: JSON.stringify({ industryName: '業種A' }),
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(
      realtimeSocket.sent.find(
        (event) =>
          event.type === 'session.update' &&
          (event.session as { instructions: string }).instructions.includes('業種A本文'),
      ),
    ).toMatchObject({ type: 'session.update', session: { instructions: expect.stringContaining('業種A本文') } });
    realtimeSocket.emit({
      type: 'response.function_call_arguments.done',
      name: 'answer_grounding',
      call_id: 'ground-1',
      arguments: JSON.stringify({ isQuestion: true, knowledgeDocumentId: 'doc-industry-a' }),
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(
      realtimeSocket.sent.find(
        (event) =>
          event.type === 'conversation.item.create' && (event.item as { call_id: string }).call_id === 'ground-1',
      ),
    ).toMatchObject({ type: 'conversation.item.create', item: { output: JSON.stringify({ accepted: true }) } });
  });

  it('uses only everyone documents and no industry declaration while reception is unreleased', async () => {
    const { realtimeSocket } = await createDurableObject('unreleased', '+81312340000');
    const update = sessionUpdateOf(realtimeSocket);
    expect(update.session.instructions).toContain('公開本文');
    expect(update.session.instructions).not.toContain('会社A本文');
    expect(update.session.tools.some((tool) => tool.name === 'declare_industry')).toBe(false);
  });
});
