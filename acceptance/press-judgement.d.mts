export declare const PRESS_LIMIT_MS: 3000;
export type PressVerdict = 'responded' | 'slow' | 'dead' | 'unsettled' | 'not-pressed';
export type PressJudgement = { verdict: PressVerdict; elapsedMs: number | null };
export declare const judgePress: (input: {
  pressedAt: number | null;
  lastChangeAt: number | null;
  settled: boolean;
  limitMs: number;
}) => PressJudgement;
