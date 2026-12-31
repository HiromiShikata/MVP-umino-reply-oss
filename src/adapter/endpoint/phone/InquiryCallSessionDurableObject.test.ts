import type { SQLInputValue } from 'node:sqlite';
import { describe, expect, it, vi } from 'vitest';
import { createFixtureDatabase } from '../rest/testing/AppFixture';

const { mockedConnectOpenAiRealtime } = vi.hoisted(() => ({ mockedConnectOpenAiRealtime: vi.fn() }));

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
      tenantId: 'tenant-1',
      receptionHours: { open: '00:00', close: '23:59' },
      outOfHoursGuidance: '受付時間外です。',
    }),
    findByTenant: async () => null,
  }),
}));
vi.mock('../../repository/d1/D1BotProfileRepository', () => ({
  d1BotProfileRepository: () => ({ findByTenantId: async () => ({ companyName: '会社' }) }),
}));
vi.mock('../../repository/d1/D1TenantSettingsRepository', () => ({
  d1TenantSettingsRepository: () => ({ findByTenant: async () => ({ companyName: '会社' }) }),
}));
vi.mock('../../repository/d1/D1PublishedKnowledgeRepository', () => ({
  d1PublishedKnowledgeRepository: () => ({ listPublished: async () => [] }),
}));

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
