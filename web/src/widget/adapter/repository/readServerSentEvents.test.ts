import { describe, expect, it } from 'vitest';
import { readServerSentEvents, type ServerSentEvent } from './readServerSentEvents';

const streamOf = (chunks: readonly string[]): ReadableStream<Uint8Array> => {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
};

const collect = async (stream: ReadableStream<Uint8Array>): Promise<ServerSentEvent[]> => {
  const events: ServerSentEvent[] = [];
  for await (const event of readServerSentEvents(stream)) {
    events.push(event);
  }
  return events;
};

describe('readServerSentEvents', () => {
  it.each([
    {
      name: 'events split across chunks in any place',
      chunks: ['event: inquiry\nda', 'ta: {"a":1}\n\nevent: answer-delta\ndata: {"text":"山', '田"}\n\n'],
      expected: [
        { event: 'inquiry', data: '{"a":1}' },
        { event: 'answer-delta', data: '{"text":"山田"}' },
      ],
    },
    {
      name: 'a multi-line data field joins its lines with a newline',
      chunks: ['event: answer-delta\ndata: first\ndata: second\n\n'],
      expected: [{ event: 'answer-delta', data: 'first\nsecond' }],
    },
    {
      name: 'a block without data is skipped and a final block without a blank line is kept',
      chunks: ['event: ping\n\nevent: answer-finished\ndata: {}'],
      expected: [{ event: 'answer-finished', data: '{}' }],
    },
    {
      name: 'a block without an event name defaults to message',
      chunks: ['data: plain\n\n'],
      expected: [{ event: 'message', data: 'plain' }],
    },
  ])('reads $name', async ({ chunks, expected }) => {
    expect(await collect(streamOf(chunks))).toEqual(expected);
  });
});
