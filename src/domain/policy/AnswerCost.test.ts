import { describe, expect, it } from 'vitest';
import { answerCostMicroYen, jstMonthRange } from './AnswerCost';

describe('answerCostMicroYen', () => {
  it.each([
    { inputTokens: 0, outputTokens: 0, expected: 0 },
    { inputTokens: 12000, outputTokens: 1200, expected: 270000 },
    { inputTokens: 1000000, outputTokens: 0, expected: 15000000 },
  ])(
    '$inputTokens input and $outputTokens output tokens cost $expected micro yen',
    ({ inputTokens, outputTokens, expected }) => {
      expect(answerCostMicroYen({ inputTokens, outputTokens })).toBe(expected);
    },
  );
});

describe('jstMonthRange', () => {
  it.each([
    { now: '2026-12-28T15:00:00.000Z', start: '2026-11-30T15:00:00.000Z', end: '2026-12-31T15:00:00.000Z' },
    { now: '2026-12-29T00:00:00.000Z', start: '2026-11-30T15:00:00.000Z', end: '2026-12-31T15:00:00.000Z' },
    { now: '2026-12-31T15:00:00.000Z', start: '2026-12-31T15:00:00.000Z', end: '2027-01-31T15:00:00.000Z' },
  ])('the Japan-time month that contains $now runs from $start to $end', ({ now, start, end }) => {
    expect(jstMonthRange(now)).toEqual({ start, end });
  });
});
