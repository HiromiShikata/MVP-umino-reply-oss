import { describe, expect, it } from 'vitest';
import { nextNotificationAttemptAt } from './NotificationRetrySchedule';

describe('nextNotificationAttemptAt', () => {
  it.each([
    [1, '2026-12-28T00:00:00.000Z', '2026-12-28T00:01:00.000Z'],
    [2, '2026-12-28T00:00:00.000Z', '2026-12-28T00:02:00.000Z'],
    [3, '2026-12-28T00:00:00.000Z', '2026-12-28T00:05:00.000Z'],
    [4, '2026-12-28T00:00:00.000Z', '2026-12-28T00:15:00.000Z'],
    [5, '2026-12-28T00:00:00.000Z', '2026-12-28T00:30:00.000Z'],
    [6, '2026-12-28T00:00:00.000Z', null],
  ])('returns the contract schedule after attempt %s', (attemptCount, nowIso, expected) => {
    expect(nextNotificationAttemptAt(attemptCount, nowIso)).toBe(expected);
  });
});
