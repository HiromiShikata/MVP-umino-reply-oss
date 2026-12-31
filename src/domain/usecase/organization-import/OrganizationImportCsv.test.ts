import { describe, expect, it } from 'vitest';
import { parseOrganizationCsv, validateOrganizationRows } from './OrganizationImportCsv';

describe('organization import CSV', () => {
  it.each([
    [
      'valid rows',
      'name,parent\nRoot,\nChild,Root',
      [
        { name: 'Root', parent: null },
        { name: 'Child', parent: 'Root' },
      ],
    ],
    ['quoted commas', 'name,parent\n"Sales, East",', [{ name: 'Sales, East', parent: null }]],
  ])('parses %s', (_name, csv, expected) => {
    expect(parseOrganizationCsv(csv)).toEqual(expected);
  });

  it('reports row number and reason for malformed rows', () => {
    expect(validateOrganizationRows([{ name: '', parent: null }])).toEqual([{ row: 2, reason: expect.any(String) }]);
  });
});
