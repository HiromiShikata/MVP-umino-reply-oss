export type GroundingEntry = {
  id: string;
  question: string;
  answer: string;
  sources: readonly { title: string; body: string }[];
};

export type GroundingVerdict = { id: string; consistent: boolean; reason: string };

export class JudgeUnavailableError extends Error {}

export type ClaudeResult = {
  status: number | null;
  stdout: string;
  stderr: string;
  error?: { code?: string };
};

export declare const claudeResult: (result: ClaudeResult) => string;

export declare const judgeCommand: (environment: { ACCEPTANCE_JUDGE_COMMAND?: string }) => string[];

export declare const judgeGroundedAnswers: (
  entries: readonly GroundingEntry[],
  runModel?: (prompt: string) => Promise<string>,
) => Promise<GroundingVerdict[]>;
