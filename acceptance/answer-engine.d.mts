export type AnswerEngineResult = {
  status: string;
  detail: string;
  [key: string]: unknown;
};

export declare const failedAnswerCount: (log: string) => number;
export declare const withAnswerEngineVerdict: (
  itemName: string,
  result: AnswerEngineResult,
  failedAnswers: number,
) => AnswerEngineResult;
