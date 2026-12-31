import { describe, expect, it } from 'vitest';
import { summarizeImportRows } from './CsvUploadErrors';

describe('summarizeImportRows', () => {
  it.each([
    ['all valid', [{ result: 'valid' }, { result: 'valid' }], { validCount: 2, invalidCount: 0 }],
    ['mixed', [{ result: 'valid' }, { result: 'invalid' }, { result: 'invited' }], { validCount: 2, invalidCount: 1 }],
    [
      'registered rows are neither valid nor invalid',
      [{ result: 'registered' }, { result: 'valid' }, { result: 'invalid' }],
      { validCount: 1, invalidCount: 1 },
    ],
    ['all invalid', [{ result: 'invalid' }], { validCount: 0, invalidCount: 1 }],
  ])('counts %s', (_name, rows, expected) => {
    expect(summarizeImportRows(rows)).toEqual(expected);
  });
});
