import { describe, expect, it } from 'vitest';
import { toE164PhoneNumber } from './PhoneNumberE164';

describe('toE164PhoneNumber', () => {
  it.each([
    ['03-1234-5678', '+81312345678'],
    ['0312345678', '+81312345678'],
    ['090 1234 5678', '+819012345678'],
    ['+81 3 1234 5678', '+81312345678'],
    ['+15555550100', '+15555550100'],
  ])('normalizes %s to %s', (input, expected) => {
    expect(toE164PhoneNumber(input)).toBe(expected);
  });

  it.each([
    ['empty', ''],
    ['letters', '03-ABCD-EFGH'],
    ['too short domestic', '0312'],
    ['plus with leading zero country', '+0312345678'],
    ['plus too short', '+12345'],
    ['bare digits without trunk prefix', '3123456789'],
  ])('rejects %s', (_label, input) => {
    expect(toE164PhoneNumber(input)).toBeNull();
  });
});
