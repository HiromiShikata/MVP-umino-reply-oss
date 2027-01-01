import { describe, expect, it } from 'vitest';

describe('acceptance run result', () => {
  it('fails when an item failed or the server stopped, but not for only NOT RUN items', async () => {
    const { finalExitCode } = await import('../acceptance/run-result.mjs');
    expect(finalExitCode(new Map([['one', { status: 'NOT RUN' }]]), false)).toBe(0);
    expect(finalExitCode(new Map([['one', { status: 'FAIL' }]]), false)).toBe(1);
    expect(finalExitCode(new Map([['one', { status: 'NOT RUN' }]]), true)).toBe(1);
  });

  it('does not count a test that was marked NOT RUN as a failure, even though it threw', async () => {
    const { failedTests, isNotRunTest } = await import('../acceptance/run-result.mjs');
    const notRun = {
      title: 'cannot be judged',
      status: 'unexpected',
      annotations: [{ type: 'not-run', description: 'no stored objects' }],
    };
    const failing = { title: 'wrong value', status: 'unexpected', annotations: [] };
    const passing = { title: 'fine', status: 'expected', annotations: [] };
    expect(isNotRunTest(notRun)).toBe(true);
    expect(failedTests([notRun, failing, passing])).toEqual([failing]);
    expect(failedTests([notRun])).toEqual([]);
  });
});
