export declare const speedResult: (
  p90: number,
  options: { readonly answeredByStandIn: boolean },
) => { readonly status: 'NOT RUN' | 'PASS' | 'FAIL'; readonly detail: string };
export declare const answerFailureCount: (input: {
  readonly logFailures: number;
  readonly storedFailuresBefore: number;
  readonly storedFailuresAfter: number;
}) => number;
export declare const standInDetail: (itemName: string, detail: string) => string;
export declare const playwrightArguments: (options: {
  readonly files: readonly string[];
  readonly project?: string;
  readonly shard?: string;
}) => string[];
