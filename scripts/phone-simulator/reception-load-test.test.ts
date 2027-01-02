import { describe, expect, it } from 'vitest';
import { receptionLoadGreetingLimitMs, receptionLoadTimeLimitMs, runReceptionLoadTest } from './reception-load-test';

describe('runReceptionLoadTest', () => {
  it('runs 30 concurrent listen-only calls within the greeting and time limits without mixing their content', async () => {
    const result = await runReceptionLoadTest(30);
    expect(result.callCount).toBe(30);
    expect(result.maxGreetingLatencyMs).toBeLessThanOrEqual(receptionLoadGreetingLimitMs);
    expect(result.elapsedMs).toBeLessThanOrEqual(receptionLoadTimeLimitMs);
    expect(result.mixedCallIds).toEqual([]);
  });
});
