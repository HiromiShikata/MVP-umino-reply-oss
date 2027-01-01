import { describe, expect, it } from 'vitest';
import type { Organization } from '../entity/organization/Organization';
import { expandWithDescendants } from './ViewableOrganization';

const org = (id: string, parentOrganizationId: string | null): Organization => ({
  id,
  tenantId: 't',
  parentOrganizationId,
  name: id,
});

const TREE: Organization[] = [
  org('hq', null),
  org('sales', 'hq'),
  org('production', 'hq'),
  org('development', 'production'),
  org('other-root', null),
];

describe('expandWithDescendants', () => {
  it.each<[string, string[], string[]]>([
    ['a leaf is itself', ['development'], ['development']],
    ['a middle node includes its children', ['production'], ['development', 'production']],
    ['a root includes the whole subtree', ['hq'], ['development', 'hq', 'production', 'sales']],
    ['two roots are unioned without duplicates', ['production', 'development'], ['development', 'production']],
    ['an unknown id is ignored', ['no-such'], []],
    ['no roots gives nothing', [], []],
  ])('%s', (_name, roots, expected) => {
    expect(expandWithDescendants(TREE, roots)).toEqual([...expected].sort());
  });

  it('terminates on a parent cycle', () => {
    const cyclic: Organization[] = [org('a', 'b'), org('b', 'a')];
    expect(expandWithDescendants(cyclic, ['a'])).toEqual(['a', 'b']);
  });
});
