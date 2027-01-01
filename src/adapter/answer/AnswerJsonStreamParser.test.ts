import { describe, expect, it } from 'vitest';
import type { AnswerEngineEvent } from '../../domain/usecase/adapter-interface/AnswerEnginePort';
import { createAnswerJsonStreamParser } from './AnswerJsonStreamParser';

const reply = JSON.stringify({
  answered: true,
  handoff: true,
  knowledge_ids: ['K06', 'K10'],
  answer: '主要マイルストーン未達時は30%返金を請求できます。\n料金は税抜です。"引用"も含む',
});

const feed = (text: string, size: number): AnswerEngineEvent[] => {
  const parser = createAnswerJsonStreamParser();
  const events: AnswerEngineEvent[] = [];
  for (let index = 0; index < text.length; index += size) {
    events.push(...parser.push(text.slice(index, index + size)));
  }
  events.push(...parser.finish().events);
  return events;
};

const verdictOf = (events: AnswerEngineEvent[]) => {
  const verdict = events.find((event) => event.kind === 'verdict');
  if (verdict?.kind !== 'verdict') {
    throw new Error('no verdict');
  }
  return verdict.verdict;
};

const answerOf = (events: AnswerEngineEvent[]) =>
  events.map((event) => (event.kind === 'answer-delta' ? event.text : '')).join('');

describe('createAnswerJsonStreamParser', () => {
  it.each([1, 2, 3, 7, 50, reply.length])(
    'reads the same verdict and answer when the reply arrives in pieces of %i characters',
    (size) => {
      const events = feed(reply, size);
      expect(verdictOf(events)).toEqual({ answered: true, handoff: true, knowledgeDocumentIds: ['K06', 'K10'] });
      expect(answerOf(events)).toBe('主要マイルストーン未達時は30%返金を請求できます。\n料金は税抜です。"引用"も含む');
    },
  );

  it('reports the verdict before any answer text', () => {
    const events = feed(reply, 4);
    expect(events[0]?.kind).toBe('verdict');
    expect(events.findIndex((event) => event.kind === 'answer-delta')).toBeGreaterThan(0);
  });

  it('decodes an escape split across two pieces', () => {
    const text = JSON.stringify({ answered: false, handoff: true, knowledge_ids: [], answer: 'a\u3042b' });
    const parser = createAnswerJsonStreamParser();
    const events: AnswerEngineEvent[] = [];
    const cut = text.indexOf('\\u') + 2;
    events.push(...parser.push(text.slice(0, cut)));
    events.push(...parser.push(text.slice(cut)));
    events.push(...parser.finish().events);
    expect(answerOf(events)).toBe('aあb');
  });

  it('throws when the reply has no verdict before its answer', () => {
    const parser = createAnswerJsonStreamParser();
    expect(() => parser.push('{"answer":"x"}')).toThrow(/verdict/);
  });

  it('throws when the cited ids are not strings', () => {
    const parser = createAnswerJsonStreamParser();
    expect(() => parser.push('{"answered":true,"handoff":false,"knowledge_ids":[1],"answer":"x')).toThrow(
      /knowledge ids/,
    );
  });

  it('reports an empty answer after its verdict', () => {
    const events = feed(JSON.stringify({ answered: false, handoff: true, knowledge_ids: [], answer: '' }), 5);
    expect(verdictOf(events)).toEqual({ answered: false, handoff: true, knowledgeDocumentIds: [] });
    expect(answerOf(events)).toBe('');
  });
});
