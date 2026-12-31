import type { AnswerEngineEvent, AnswerEngineVerdict } from '../../domain/usecase/adapter-interface/AnswerEnginePort';

const ANSWER_KEY = /"answer"\s*:\s*"/;

export interface AnswerJsonStreamParser {
  push(delta: string): AnswerEngineEvent[];
  finish(): { readonly events: AnswerEngineEvent[] };
  outputText(): string;
}

export const createAnswerJsonStreamParser = (): AnswerJsonStreamParser => {
  let buffer = '';
  let verdictReported = false;
  let answerStart = -1;
  let decodedAnswer = '';

  return {
    push(delta) {
      buffer += delta;
      const events: AnswerEngineEvent[] = [];
      if (!verdictReported) {
        const match = ANSWER_KEY.exec(buffer);
        if (match === null) {
          return events;
        }
        events.push({ kind: 'verdict', verdict: verdictFromHead(buffer.slice(0, match.index)) });
        verdictReported = true;
        answerStart = match.index + match[0].length;
      }
      const decoded = decodeStringPrefix(buffer.slice(answerStart));
      if (decoded.length > decodedAnswer.length) {
        events.push({ kind: 'answer-delta', text: decoded.slice(decodedAnswer.length) });
        decodedAnswer = decoded;
      }
      return events;
    },
    finish() {
      const complete = parseCompleteReply(buffer);
      const events: AnswerEngineEvent[] = [];
      if (!verdictReported) {
        events.push({ kind: 'verdict', verdict: verdictOf(complete) });
        verdictReported = true;
      }
      if (complete.answer.length > decodedAnswer.length) {
        events.push({ kind: 'answer-delta', text: complete.answer.slice(decodedAnswer.length) });
        decodedAnswer = complete.answer;
      }
      return { events };
    },
    outputText: () => buffer,
  };
};

const verdictFromHead = (head: string): AnswerEngineVerdict => {
  const closed = `${head.replace(/[\s,]*$/, '')}}`;
  const parsed: unknown = JSON.parse(closed);
  return verdictOf(parsed);
};

const parseCompleteReply = (
  text: string,
): { answered: boolean; handoff: boolean; knowledge_ids: string[]; answer: string } => {
  const parsed: unknown = JSON.parse(text);
  if (!isRecord(parsed) || typeof parsed.answer !== 'string') {
    throw new Error('the answer engine reply has no answer text');
  }
  return { ...(parsed as { answered: boolean; handoff: boolean; knowledge_ids: string[] }), answer: parsed.answer };
};

const verdictOf = (value: unknown): AnswerEngineVerdict => {
  if (!isRecord(value) || typeof value.answered !== 'boolean' || typeof value.handoff !== 'boolean') {
    throw new Error('the answer engine reply has no verdict');
  }
  const ids = value.knowledge_ids;
  if (!Array.isArray(ids) || !ids.every((id): id is string => typeof id === 'string')) {
    throw new Error('the answer engine reply has invalid knowledge ids');
  }
  return { answered: value.answered, handoff: value.handoff, knowledgeDocumentIds: ids };
};

const decodeStringPrefix = (raw: string): string => {
  let index = 0;
  while (index < raw.length) {
    const character = raw[index];
    if (character === '"') {
      break;
    }
    if (character === '\\') {
      if (index + 1 >= raw.length) {
        break;
      }
      const step = raw[index + 1] === 'u' ? 6 : 2;
      if (index + step > raw.length) {
        break;
      }
      index += step;
      continue;
    }
    index += 1;
  }
  return JSON.parse(`"${raw.slice(0, index)}"`) as string;
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
