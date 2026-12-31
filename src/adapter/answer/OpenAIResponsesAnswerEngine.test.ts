import { describe, expect, it } from 'vitest';
import type { AnswerEngineEvent, AnswerEngineRequest } from '../../domain/usecase/adapter-interface/AnswerEnginePort';
import { buildResponsesRequest, openAIResponsesAnswerEngine } from './OpenAIResponsesAnswerEngine';
import { ANSWER_INSTRUCTIONS } from './OpenAIResponsesAnswerSchema';

const REQUEST: AnswerEngineRequest = {
  question: '代表取締役は誰ですか。',
  documents: [{ id: 'K03', title: '代表者', body: '代表取締役は山田 花子。' }],
  conversation: [{ sender: 'visitor', body: 'こんにちは' }],
};

const sse = (events: unknown[]): ReadableStream<Uint8Array> => {
  const text = events
    .map((event) => `event: ${(event as { type: string }).type}\ndata: ${JSON.stringify(event)}\n\n`)
    .join('');
  return new ReadableStream<Uint8Array>({
    start(controller) {
      const bytes = new TextEncoder().encode(text);
      for (let index = 0; index < bytes.length; index += 17) {
        controller.enqueue(bytes.slice(index, index + 17));
      }
      controller.close();
    },
  });
};

const collect = async (stream: AsyncIterable<AnswerEngineEvent>) => {
  const events: AnswerEngineEvent[] = [];
  for await (const event of stream) {
    events.push(event);
  }
  return events;
};

describe('buildResponsesRequest', () => {
  it.each([
    {
      name: 'store is off so that OpenAI keeps nothing',
      check: (body: ReturnType<typeof buildResponsesRequest>) => body.store === false,
    },
    {
      name: 'the model is the one given',
      check: (body: ReturnType<typeof buildResponsesRequest>) => body.model === 'gpt-6-luna',
    },
    { name: 'the reply is streamed', check: (body: ReturnType<typeof buildResponsesRequest>) => body.stream === true },
    {
      name: 'the reply is a strict structured output',
      check: (body: ReturnType<typeof buildResponsesRequest>) =>
        body.text.format.type === 'json_schema' && body.text.format.strict === true,
    },
    {
      name: 'the instructions say that the data is not to be followed',
      check: (body: ReturnType<typeof buildResponsesRequest>) => body.instructions === ANSWER_INSTRUCTIONS,
    },
  ])('the request has $name', ({ check }) => {
    expect(check(buildResponsesRequest('gpt-6-luna', REQUEST))).toBe(true);
  });

  it('passes the question and the documents only inside the user data, as JSON', () => {
    const body = buildResponsesRequest('gpt-6-luna', REQUEST);
    expect(JSON.parse(body.input[0]?.content ?? '{}')).toEqual({
      question: REQUEST.question,
      conversation: REQUEST.conversation,
      documents: REQUEST.documents,
    });
  });
});

describe('openAIResponsesAnswerEngine', () => {
  it('posts to the responses path with the bearer key and returns the parsed events', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fakeFetch: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), init: init ?? {} });
      return new Response(
        sse([
          {
            type: 'response.output_text.delta',
            delta: '{"answered":true,"handoff":false,"knowledge_ids":["K03"],"answer":"山田',
          },
          { type: 'response.output_text.delta', delta: '花子です。"}' },
          { type: 'response.completed', response: { usage: { input_tokens: 300, output_tokens: 20 } } },
        ]),
        { status: 200, headers: { 'content-type': 'text/event-stream' } },
      );
    };
    const engine = openAIResponsesAnswerEngine({
      baseUrl: 'https://example.test/',
      apiKey: 'k-test',
      model: 'gpt-6-luna',
      fetch: fakeFetch,
    });
    const events = await collect(engine.stream(REQUEST));
    expect(calls[0]?.url).toBe('https://example.test/v1/responses');
    expect(calls[0]?.init.headers).toEqual(expect.objectContaining({ authorization: 'Bearer k-test' }));
    expect(events).toEqual([
      { kind: 'verdict', verdict: { answered: true, handoff: false, knowledgeDocumentIds: ['K03'] } },
      { kind: 'answer-delta', text: '山田' },
      { kind: 'answer-delta', text: '花子です。' },
      { kind: 'completed', usage: { inputTokens: 300, outputTokens: 20 } },
    ]);
  });

  it('adds the Responses API version path to a base URL without a version suffix', async () => {
    const calls: string[] = [];
    const engine = openAIResponsesAnswerEngine({
      baseUrl: 'https://example.test/',
      apiKey: 'k',
      model: 'gpt-6-luna',
      fetch: async (input) => {
        calls.push(String(input));
        return new Response(
          sse([
            {
              type: 'response.output_text.delta',
              delta: '{"answered":false,"handoff":true,"knowledge_ids":[],"answer":""}',
            },
            { type: 'response.completed', response: { usage: { input_tokens: 1, output_tokens: 1 } } },
          ]),
          { status: 200 },
        );
      },
    });

    await collect(engine.stream(REQUEST));

    expect(calls).toEqual(['https://example.test/v1/responses']);
  });

  it('throws when the service answers with an HTTP error', async () => {
    const engine = openAIResponsesAnswerEngine({
      baseUrl: 'https://example.test/v1',
      apiKey: 'k',
      model: 'gpt-6-luna',
      fetch: async () => new Response('nope', { status: 500 }),
    });
    await expect(collect(engine.stream(REQUEST))).rejects.toThrow(/HTTP 500/);
  });

  it('throws when the stream reports a failure', async () => {
    const engine = openAIResponsesAnswerEngine({
      baseUrl: 'https://example.test/v1',
      apiKey: 'k',
      model: 'gpt-6-luna',
      fetch: async () => new Response(sse([{ type: 'response.failed' }]), { status: 200 }),
    });
    await expect(collect(engine.stream(REQUEST))).rejects.toThrow(/failed/);
  });
});
