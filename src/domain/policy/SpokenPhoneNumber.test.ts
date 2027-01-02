import { describe, expect, it } from 'vitest';
import { spokenPhoneNumber } from './SpokenPhoneNumber';

describe('spokenPhoneNumber', () => {
  const cases: ReadonlyArray<{ name: string; text: string; expected: string | null }> = [
    { name: 'plain digits of a landline', text: '0312345678', expected: '0312345678' },
    { name: 'hyphenated mobile number', text: '090-1234-5678', expected: '09012345678' },
    { name: 'full-width digits', text: '０９０１２３４５６７８', expected: '09012345678' },
    { name: 'spaces between digit groups', text: '090 1234 5678', expected: '09012345678' },
    { name: 'no digits at all', text: 'わかりません', expected: null },
    { name: 'too few digits', text: '0312', expected: null },
  ];
  it.each(cases)('$name', ({ text, expected }) => {
    expect(spokenPhoneNumber(text)).toBe(expected);
  });
});
