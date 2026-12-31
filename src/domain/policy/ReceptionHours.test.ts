import { describe, expect, it } from 'vitest';
import { isWithinReceptionHours, jstMinutesOfDay } from './ReceptionHours';

const hours = { open: '09:00', close: '22:00' };

describe('isWithinReceptionHours', () => {
  it.each([
    { name: 'opening minute', utc: '2026-12-29T00:00:00.000Z', expected: true },
    { name: 'just before closing', utc: '2026-12-29T12:59:59.000Z', expected: true },
    { name: 'closing minute is outside', utc: '2026-12-29T13:00:00.000Z', expected: false },
    { name: 'before opening', utc: '2026-12-28T23:59:59.000Z', expected: false },
    { name: 'midday in Japan', utc: '2026-12-29T03:00:00.000Z', expected: true },
    { name: 'late night in Japan', utc: '2026-12-29T14:30:00.000Z', expected: false },
  ])('$name -> $expected', ({ utc, expected }) => {
    expect(isWithinReceptionHours(utc, hours)).toBe(expected);
  });

  it('rejects a malformed clock time instead of guessing', () => {
    expect(() => isWithinReceptionHours('2026-12-29T03:00:00.000Z', { open: '9:00', close: '22:00' })).toThrow();
  });
});

describe('jstMinutesOfDay', () => {
  it('wraps across midnight from UTC', () => {
    expect(jstMinutesOfDay('2026-12-29T16:00:00.000Z')).toBe(60);
  });
});
