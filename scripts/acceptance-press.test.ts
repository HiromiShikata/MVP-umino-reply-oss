import { describe, expect, it } from 'vitest';

describe('press judgement', () => {
  it.each([
    [{ pressedAt: 100, lastChangeAt: 500, settled: true, limitMs: 3000 }, 'responded', 400],
    [{ pressedAt: 100, lastChangeAt: 3201, settled: true, limitMs: 3000 }, 'slow', 3101],
    [{ pressedAt: 100, lastChangeAt: null, settled: true, limitMs: 3000 }, 'dead', null],
    [{ pressedAt: 100, lastChangeAt: 500, settled: false, limitMs: 3000 }, 'unsettled', null],
    [{ pressedAt: null, lastChangeAt: 500, settled: true, limitMs: 3000 }, 'not-pressed', null],
  ])('judges %s as %s', async (input, verdict, elapsedMs) => {
    const { judgePress } = await import('../acceptance/press-judgement.mjs');
    expect(judgePress(input)).toEqual({ verdict, elapsedMs });
  });
});
