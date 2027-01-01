import { describe, expect, it } from 'vitest';
import { buildOrganizationTree, movableParentOptions } from './OrganizationTree';

const organization = (id: string, parentOrganizationId: string | null, name: string) => ({
  id,
  parentOrganizationId,
  name,
});

describe('OrganizationTree', () => {
  it('builds trees and excludes unsafe movable parents', () => {
    const cases = [
      {
        name: 'puts roots first and sorts children by code-unit name order',
        run: () =>
          buildOrganizationTree([
            organization('child-z', 'root', 'Zebra'),
            organization('root', null, 'Root'),
            organization('child-a', 'root', 'Apple'),
          ]),
        expected: [
          {
            id: 'root',
            parentOrganizationId: null,
            name: 'Root',
            children: [
              { id: 'child-a', parentOrganizationId: 'root', name: 'Apple', children: [] },
              { id: 'child-z', parentOrganizationId: 'root', name: 'Zebra', children: [] },
            ],
          },
        ],
      },
      {
        name: 'promotes an organization whose parent is missing to a root',
        run: () => buildOrganizationTree([organization('orphan', 'missing', 'Orphan')]),
        expected: [{ id: 'orphan', parentOrganizationId: 'missing', name: 'Orphan', children: [] }],
      },
      {
        name: 'makes a cyclic member a root instead of looping or dropping it',
        run: () =>
          buildOrganizationTree([
            organization('cycle-a', 'cycle-b', 'A'),
            organization('cycle-b', 'cycle-a', 'B'),
            organization('root', null, 'Root'),
          ]),
        expected: [
          { id: 'cycle-a', parentOrganizationId: 'cycle-b', name: 'A', children: [] },
          { id: 'cycle-b', parentOrganizationId: 'cycle-a', name: 'B', children: [] },
          { id: 'root', parentOrganizationId: null, name: 'Root', children: [] },
        ],
      },
      {
        name: 'excludes the organization and all descendants from movable parent options',
        run: () =>
          movableParentOptions(
            [
              organization('root', null, 'Root'),
              organization('branch', 'root', 'Branch'),
              organization('leaf', 'branch', 'Leaf'),
              organization('other', 'root', 'Other'),
            ],
            'branch',
          ),
        expected: [organization('root', null, 'Root'), organization('other', 'root', 'Other')],
      },
    ];

    for (const testCase of cases) {
      expect(testCase.run(), testCase.name).toEqual(testCase.expected);
    }
  });
});
