import { describe, expect, it } from 'vitest';
import { buildOrganizationTree } from './OrganizationTree';

describe('buildOrganizationTree', () => {
  it('builds nested children from a flat organization list', () => {
    expect(
      buildOrganizationTree([
        { id: 'root', tenantId: 'tenant-a', parentOrganizationId: null, name: 'Root' },
        { id: 'child', tenantId: 'tenant-a', parentOrganizationId: 'root', name: 'Child' },
        { id: 'grandchild', tenantId: 'tenant-a', parentOrganizationId: 'child', name: 'Grandchild' },
      ]),
    ).toEqual([
      {
        id: 'root',
        name: 'Root',
        children: [{ id: 'child', name: 'Child', children: [{ id: 'grandchild', name: 'Grandchild', children: [] }] }],
      },
    ]);
  });
});
