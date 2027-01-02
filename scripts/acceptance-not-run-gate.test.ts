import { describe, expect, it } from 'vitest';

describe('acceptance not-run gate', () => {
  it.each([
    {
      name: 'a log with no NOT RUN item has no names',
      log: 'ITEM phone-own-processing: PASS (p90 1200 ms)\nRESULT: 1 passed, 0 failed, 0 not run\n',
      expected: [],
    },
    {
      name: 'a NOT RUN item is named, with its reason after the status',
      log: 'ITEM screens: NOT RUN (screens not reached: /calls/:id)\n',
      expected: ['screens'],
    },
    {
      name: 'every NOT RUN item is named in order and other lines are ignored',
      log: 'ITEM web-own-processing: NOT RUN (no run)\nITEM phone-own-processing: PASS\nITEM press: NOT RUN\n',
      expected: ['web-own-processing', 'press'],
    },
    {
      name: 'an item outside this job (not selected by --only) is not counted',
      log: 'ITEM navigation: NOT RUN (not selected by --only)\nITEM screens: NOT RUN (screens not reached)\n',
      expected: ['screens'],
    },
    {
      name: 'a FAIL line is not treated as NOT RUN',
      log: 'ITEM isolation: FAIL (expected 403)\n',
      expected: [],
    },
  ])('$name', async ({ log, expected }) => {
    const { notRunItemNames } = await import('../acceptance/not-run-gate.mjs');
    expect(notRunItemNames(log)).toEqual(expected);
  });
});
