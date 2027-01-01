import { describe, expect, it } from 'vitest';

describe('acceptance run result', () => {
  it('fails when an item failed or the server stopped, but not for only NOT RUN items', async () => {
    const { finalExitCode } = await import('../acceptance/run-result.mjs');
    expect(finalExitCode(new Map([['one', { status: 'NOT RUN' }]]), false)).toBe(0);
    expect(finalExitCode(new Map([['one', { status: 'FAIL' }]]), false)).toBe(1);
    expect(finalExitCode(new Map([['one', { status: 'NOT RUN' }]]), true)).toBe(1);
  });
});
