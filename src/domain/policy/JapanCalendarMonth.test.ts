import { describe, expect, it } from 'vitest';
import { japanCalendarMonth } from './JapanCalendarMonth';

describe('japanCalendarMonth', () => {
  it.each([
    {
      utcIso: '2026-12-31T14:59:59.999Z',
      expected: { fromIso: '2026-11-30T15:00:00.000Z', toIso: '2026-12-31T15:00:00.000Z' },
    },
    {
      utcIso: '2026-12-31T15:00:00.000Z',
      expected: { fromIso: '2026-12-31T15:00:00.000Z', toIso: '2027-01-31T15:00:00.000Z' },
    },
    {
      utcIso: '2027-01-31T14:59:59.999Z',
      expected: { fromIso: '2026-12-31T15:00:00.000Z', toIso: '2027-01-31T15:00:00.000Z' },
    },
  ])('returns the half-open UTC bounds for $utcIso', ({ utcIso, expected }) => {
    expect(japanCalendarMonth(utcIso)).toMatchObject(expected);
  });
});
