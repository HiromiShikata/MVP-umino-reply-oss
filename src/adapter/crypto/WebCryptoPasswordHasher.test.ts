import { describe, expect, it } from 'vitest';
import { PBKDF2_ITERATIONS, webCryptoPasswordHasher } from './WebCryptoPasswordHasher';

describe('webCryptoPasswordHasher', () => {
  const hasher = webCryptoPasswordHasher(1);

  it('verifies the password it hashed and rejects any other', async () => {
    const stored = await hasher.hash('correct-horse-battery');
    expect(await hasher.verify('correct-horse-battery', stored)).toBe(true);
    expect(await hasher.verify('correct-horse-batter', stored)).toBe(false);
  });

  it('stores a fresh salt each time', async () => {
    expect(await hasher.hash('same')).not.toBe(await hasher.hash('same'));
  });

  it.each([
    ['an unknown scheme', 'bcrypt$100000$AAAA$BBBB'],
    ['a missing part', 'pbkdf2-sha256$100000$AAAA'],
    ['a non-numeric iteration count', 'pbkdf2-sha256$many$AAAA$BBBB'],
  ])('returns false for %s', async (_name, stored) => {
    expect(await hasher.verify('anything', stored)).toBe(false);
  });

  it('uses the Workers-compatible iteration count', () => {
    expect(PBKDF2_ITERATIONS).toBe(100_000);
  });
});
