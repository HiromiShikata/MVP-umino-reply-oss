import { japanCalendarMonth } from './JapanCalendarMonth';

export const ANSWER_MICRO_YEN_PER_INPUT_TOKEN = 15;
export const ANSWER_MICRO_YEN_PER_OUTPUT_TOKEN = 75;

export interface AnswerTokenUsage {
  readonly inputTokens: number;
  readonly outputTokens: number;
}

export const answerCostMicroYen = (usage: AnswerTokenUsage): number =>
  usage.inputTokens * ANSWER_MICRO_YEN_PER_INPUT_TOKEN + usage.outputTokens * ANSWER_MICRO_YEN_PER_OUTPUT_TOKEN;

export const jstMonthRange = (nowIso: string): { readonly start: string; readonly end: string } => {
  const month = japanCalendarMonth(nowIso);
  return {
    start: month.fromIso,
    end: month.toIso,
  };
};
