export declare const finalExitCode: (
  results: Map<string, { status: string }>,
  serverStoppedDuringRun: boolean,
) => number;

export declare const isNotRunTest: (test: { annotations: { type: string }[] }) => boolean;
export declare const failedTests: <T extends { status: string; annotations: { type: string }[] }>(tests: T[]) => T[];
