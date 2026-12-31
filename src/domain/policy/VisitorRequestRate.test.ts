import { describe, expect, it } from 'vitest';
import { DEFAULT_VISITOR_REQUESTS_PER_MINUTE, visitorRequestWindowStart } from './VisitorRequestRate';

describe('visitor request rate', () => {
  it('allows 10 requests per minute per source by default', () => {
    expect(DEFAULT_VISITOR_REQUESTS_PER_MINUTE).toBe(10);
  });
});

describe('visitorRequestWindowStart', () => {
  it.each([
    { now: '2026-12-29T00:01:00.000Z', expected: '2026-12-29T00:00:00.000Z' },
    { now: '2026-12-29T00:00:30.000Z', expected: '2026-12-28T23:59:30.000Z' },
  ])('one minute before $now is $expected', ({ now, expected }) => {
    expect(visitorRequestWindowStart(now)).toBe(expected);
  });
});
