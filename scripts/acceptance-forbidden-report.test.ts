import { describe, expect, it } from 'vitest';
import { forbiddenHitLine } from '../acceptance/forbidden-report.mjs';

describe('forbidden hit lines', () => {
  it('reports hit lines and redacts matching paths', () => {
    const cases = [
      {
        file: 'reports/clean.log',
        line: 4,
        words: ['zindle'],
        expected: 'forbidden-word hit: reports/clean.log:4',
      },
      {
        file: 'reports/ZINDLE.log',
        line: 8,
        words: ['zindle'],
        expected: 'forbidden-word hit: <redacted path>:8',
      },
      {
        file: 'morphex/archive.log',
        line: 15,
        words: ['morphex'],
        expected: 'forbidden-word hit: <redacted path>:15',
      },
      {
        file: 'reports/ZINDLE-MORPHEX.log',
        line: 23,
        words: ['zindle', 'morphex'],
        expected: 'forbidden-word hit: <redacted path>:23',
      },
    ] as const;

    for (const testCase of cases) {
      expect(forbiddenHitLine(testCase.file, testCase.line, testCase.words)).toBe(testCase.expected);
    }
  });
});
