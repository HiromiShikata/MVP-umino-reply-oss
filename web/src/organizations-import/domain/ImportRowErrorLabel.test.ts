import { describe, expect, it } from 'vitest';
import { importStatusLabel } from './ImportRowErrorLabel';

describe('ImportRowErrorLabel', () => {
  it('returns the exact Japanese label for every import status', () => {
    const cases = [
      { name: 'labels a validated row', input: 'validated' as const, expected: '検証済み' },
      { name: 'labels an applied row', input: 'applied' as const, expected: '適用済み' },
      { name: 'labels a rejected row', input: 'rejected' as const, expected: '却下' },
    ];

    for (const testCase of cases) {
      expect(importStatusLabel(testCase.input), testCase.name).toBe(testCase.expected);
    }
  });
});
