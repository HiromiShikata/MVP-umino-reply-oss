import { describe, expect, it } from 'vitest';
import { isWithinReceptionHours } from '../../src/domain/policy/ReceptionHours';
import { closedLineHoursAt } from './closedLineHours.mjs';

const MINUTE_MS = 60_000;

describe('closedLineHoursAt', () => {
  it('keeps the present time outside the hours for at least twenty-two hours after seeding', () => {
    for (let hour = 0; hour < 24; hour += 1) {
      for (const minute of [0, 1, 30, 59]) {
        const seed = Date.UTC(2026, 11, 29, (hour + 15) % 24, minute);
        const hours: { open: string; close: string } = closedLineHoursAt(seed);
        expect(hours.open < hours.close).toBe(true);
        expect(/^([01]\d|2[0-3]):[0-5]\d$/.test(hours.close)).toBe(true);
        for (let elapsed = 0; elapsed < 22 * 60; elapsed += 7) {
          expect(isWithinReceptionHours(new Date(seed + elapsed * MINUTE_MS).toISOString(), hours)).toBe(false);
        }
      }
    }
  });
});
