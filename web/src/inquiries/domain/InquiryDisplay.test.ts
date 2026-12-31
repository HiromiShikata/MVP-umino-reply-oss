import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatInquiryTime } from './InquiryDisplay';

describe('formatInquiryTime', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('formats an inquiry timestamp in Japan time with month, day, hour, and minute', () => {
    vi.stubEnv('TZ', 'UTC');

    expect(formatInquiryTime('2026-12-01T15:30:00.000Z')).toBe('12/2 00:30');
  });
});
