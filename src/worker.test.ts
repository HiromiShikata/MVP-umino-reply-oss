import { beforeEach, describe, expect, it, vi } from 'vitest';
import { unstable_readConfig } from 'wrangler';
import type { AnswerEnginePort } from './domain/usecase/adapter-interface/AnswerEnginePort';
import type { Env } from './worker';

const { mockedCreateApp, mockedEnqueueOperatorErrorMail } = vi.hoisted(() => ({
  mockedCreateApp: vi.fn(),
  mockedEnqueueOperatorErrorMail: vi.fn(),
}));

vi.mock('./adapter/endpoint/rest/createApp', () => ({ createApp: mockedCreateApp }));
vi.mock('./adapter/mail/OperatorErrorMail', async () => {
  const actual = await vi.importActual<typeof import('./adapter/mail/OperatorErrorMail')>(
    './adapter/mail/OperatorErrorMail',
  );
  return { ...actual, enqueueOperatorErrorMail: mockedEnqueueOperatorErrorMail };
});

const worker = (await import('./worker')).default;

const environment = (overrides: Partial<Env> = {}): Env =>
  ({
    DB: {} as D1Database,
    ASSETS: { fetch: vi.fn() } as unknown as Fetcher,
    RECORDINGS: {} as R2Bucket,
    INQUIRY_CALL_SESSION: {} as DurableObjectNamespace,
    TWILIO_AUTH_TOKEN: '',
    OPENAI_API_KEY: '',
    EMAIL: { send: async () => undefined },
    MAIL_FROM: 'noreply@reply.example.test',
    INQUIRY_SERVICE_STATE: 'released',
    ...overrides,
  }) as Env;

const apiRequest = { url: 'https://request.example.test/api/v1/session' } as Request;

describe('worker web-answer wiring', () => {
  beforeEach(() => {
    mockedCreateApp.mockClear();
    mockedEnqueueOperatorErrorMail.mockClear();
  });
  it('queues an operator error mail and rethrows an unexpected fetch exception', async () => {
    const error = new Error('unexpected');
    mockedCreateApp.mockReturnValue({ fetch: vi.fn().mockRejectedValue(error) } as never);
    mockedEnqueueOperatorErrorMail.mockResolvedValue(undefined);

    await expect(
      worker.fetch(
        apiRequest,
        environment({ PUBLIC_BASE_URL: 'https://reply.example.test', OPERATOR_ERROR_MAIL_TO: 'operator@example.test' }),
      ),
    ).rejects.toBe(error);

    expect(mockedEnqueueOperatorErrorMail).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'operator@example.test', kind: 'unexpected exception', error }),
    );
  });

  it('does not queue an operator error mail without its configured address and rethrows the original exception', async () => {
    const error = new Error('unexpected');
    mockedCreateApp.mockReturnValue({ fetch: vi.fn().mockRejectedValue(error) } as never);
    mockedEnqueueOperatorErrorMail.mockRejectedValue(new Error('OPERATOR_ERROR_MAIL_TO is required'));

    await expect(worker.fetch(apiRequest, environment({ PUBLIC_BASE_URL: 'https://reply.example.test' }))).rejects.toBe(
      error,
    );
    expect(mockedEnqueueOperatorErrorMail).toHaveBeenCalledWith(expect.objectContaining({ to: undefined, error }));
  });
  it('declares PUBLIC_BASE_URL only in the production Wrangler configuration', () => {
    const topLevelConfig = unstable_readConfig({ config: 'wrangler.jsonc' });
    const productionConfig = unstable_readConfig({ config: 'wrangler.jsonc', env: 'production' });

    expect(topLevelConfig.vars?.PUBLIC_BASE_URL).toBeUndefined();
    expect(productionConfig.vars?.PUBLIC_BASE_URL).toBe('https://reply.sample-kobo.example.com');
  });

  it('rejects an API request when PUBLIC_BASE_URL is absent', async () => {
    mockedCreateApp.mockReturnValue({ fetch: vi.fn() } as never);

    await expect(worker.fetch(apiRequest, environment())).rejects.toThrow('PUBLIC_BASE_URL is required');
    expect(mockedCreateApp).not.toHaveBeenCalled();
  });

  it('passes PUBLIC_BASE_URL to the app and uses the OpenAI default base URL', async () => {
    mockedCreateApp.mockClear();
    mockedCreateApp.mockReturnValue({ fetch: vi.fn().mockResolvedValue(new Response('ok')) } as never);
    const originalFetch = globalThis.fetch;
    const calls: string[] = [];
    globalThis.fetch = (async (input) => {
      calls.push(String(input));
      return new Response(
        'event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"{\\"answered\\":false,\\"handoff\\":true,\\"knowledge_ids\\":[],\\"answer\\":\\"\\"}"}\n\n',
        { status: 200 },
      );
    }) as typeof fetch;
    try {
      await worker.fetch(apiRequest, environment({ PUBLIC_BASE_URL: 'https://reply.example.test' }));
      const dependencies = mockedCreateApp.mock.calls[0]?.[0];
      expect(dependencies?.publicBaseUrl).toBe('https://reply.example.test');
      const answerEngine = dependencies?.answerEngine as AnswerEnginePort;
      const events: unknown[] = [];
      for await (const event of answerEngine.stream({ question: '質問', documents: [], conversation: [] })) {
        events.push(event);
      }
      expect(calls).toEqual(['https://api.openai.com/v1/responses']);
      expect(events[0]).toEqual({
        kind: 'verdict',
        verdict: { answered: false, handoff: true, knowledgeDocumentIds: [] },
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
