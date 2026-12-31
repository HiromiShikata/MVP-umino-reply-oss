import { describe, expect, it } from 'vitest';
import { inquiryServiceStateOf } from './InquiryServiceState';

describe('inquiryServiceStateOf', () => {
  it.each([
    { value: 'released', expected: 'released' },
    { value: 'unreleased', expected: 'unreleased' },
    { value: '', expected: 'unreleased' },
    { value: 'RELEASED', expected: 'unreleased' },
    { value: null, expected: 'unreleased' },
  ])('returns $expected for $value', ({ value, expected }) => {
    expect(inquiryServiceStateOf(value)).toBe(expected);
  });
});
