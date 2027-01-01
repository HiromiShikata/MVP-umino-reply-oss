import { describe, expect, it } from 'vitest';
import { constantTimeEquals } from './ConstantTimeEquals';

describe('constantTimeEquals', () => {
  it.each([
    { name: 'equal strings', left: 'abc', right: 'abc', expected: true },
    { name: 'both empty', left: '', right: '', expected: true },
    { name: 'a different last character', left: 'abc', right: 'abd', expected: false },
    { name: 'a shorter right side', left: 'abc', right: 'ab', expected: false },
    { name: 'a longer right side', left: 'abc', right: 'abcd', expected: false },
    { name: 'an empty right side', left: 'abc', right: '', expected: false },
    { name: 'an empty left side', left: '', right: 'abc', expected: false },
    { name: 'a trailing NUL character', left: 'abc', right: 'abc\u0000', expected: false },
  ])('returns $expected for $name', ({ left, right, expected }) => {
    expect(constantTimeEquals(left, right)).toBe(expected);
  });
});
