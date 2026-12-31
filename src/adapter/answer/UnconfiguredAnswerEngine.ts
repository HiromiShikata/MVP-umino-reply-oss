import type { AnswerEnginePort } from '../../domain/usecase/adapter-interface/AnswerEnginePort';

export const unconfiguredAnswerEngine: AnswerEnginePort = {
  stream: () => ({
    [Symbol.asyncIterator]: () => ({
      next: () => Promise.reject(new Error('the answer engine is not configured')),
    }),
  }),
};
