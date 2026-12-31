import type {
  AnswerEngineEvent,
  AnswerEnginePort,
  AnswerEngineRequest,
} from '../../domain/usecase/adapter-interface/AnswerEnginePort';

export const reportingAnswerEngine = (input: {
  readonly engine: AnswerEnginePort;
  readonly report: (error: unknown) => Promise<void>;
}): AnswerEnginePort => ({
  async *stream(request: AnswerEngineRequest): AsyncIterable<AnswerEngineEvent> {
    try {
      yield* input.engine.stream(request);
    } catch (error) {
      await input.report(error);
      throw error;
    }
  },
});
