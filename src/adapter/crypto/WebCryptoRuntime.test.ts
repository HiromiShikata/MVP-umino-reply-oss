import { describe, expect, it } from 'vitest';
import { webCryptoRuntime } from './WebCryptoRuntime';

describe('webCryptoRuntime', () => {
  const fixedNow = new Date('2026-12-28T10:00:00.000Z');
  const runtime = webCryptoRuntime(() => fixedNow);

  it('gives the time as a UTC ISO string', () => {
    expect(runtime.nowIso()).toBe('2026-12-28T10:00:00.000Z');
  });

  it('gives a URL-safe secret that differs each call and hashes it to a stable hex digest', async () => {
    const secret = runtime.newSecret();
    expect(secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(runtime.newSecret()).not.toBe(secret);
    expect(await runtime.hashSecret(secret)).toMatch(/^[0-9a-f]{64}$/);
    expect(await runtime.hashSecret(secret)).toBe(await runtime.hashSecret(secret));
  });
});
