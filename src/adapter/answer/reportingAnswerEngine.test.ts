import { describe, expect, it, vi } from 'vitest';
import type {
  AnswerEngineEvent,
  AnswerEnginePort,
  AnswerEngineRequest,
} from '../../domain/usecase/adapter-interface/AnswerEnginePort';
import { reportingAnswerEngine } from './reportingAnswerEngine';

const request: AnswerEngineRequest = { question: 'q', documents: [], conversation: [] };

describe('reportingAnswerEngine', () => {
  it.each([
    {
      name: 'forwards the events and reports nothing when the engine succeeds',
      engine: async function* (): AsyncIterable<AnswerEngineEvent> {
        yield { kind: 'answer-delta', text: 'a' };
      },
      expectedEvents: [{ kind: 'answer-delta', text: 'a' }],
      expectedReports: 0,
      expectsThrow: false,
    },
    {
      name: 'reports a failure and rethrows the same error',
      engine: async function* (): AsyncIterable<AnswerEngineEvent> {
        yield { kind: 'answer-delta', text: 'a' };
        throw new TypeError('upstream');
      },
      expectedEvents: [{ kind: 'answer-delta', text: 'a' }],
      expectedReports: 1,
      expectsThrow: true,
    },
  ])('$name', async ({ engine, expectedEvents, expectedReports, expectsThrow }) => {
    const report = vi.fn(async () => undefined);
    const port: AnswerEnginePort = reportingAnswerEngine({ engine: { stream: engine }, report });
    const events: AnswerEngineEvent[] = [];
    let thrown: unknown;
    try {
      for await (const event of port.stream(request)) events.push(event);
    } catch (error) {
      thrown = error;
    }
    expect(events).toEqual(expectedEvents);
    expect(report).toHaveBeenCalledTimes(expectedReports);
    expect(thrown instanceof TypeError).toBe(expectsThrow);
    if (expectsThrow) expect(report).toHaveBeenCalledWith(thrown);
  });
});
