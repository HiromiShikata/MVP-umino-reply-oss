import { describe, expect, it } from 'vitest';
import type { RoleKind } from '../entity/role/Role';
import type { AuthenticatedActor } from './AuthenticatedActor';
import { canViewCallOrganization } from './CallViewing';

const actor = (roleKind: RoleKind): AuthenticatedActor => ({
  userId: 'user-1',
  tenantId: 'tenant-1',
  roleKind,
  permissions: ['CallRecordManagement'],
});

describe('canViewCallOrganization', () => {
  it.each<{ name: string; role: RoleKind; org: string | null; viewable: string[]; expected: boolean }>([
    { name: 'owner sees a call in any organization', role: 'owner', org: 'org-a', viewable: [], expected: true },
    { name: 'owner sees a call without organization', role: 'owner', org: null, viewable: [], expected: true },
    {
      name: 'staff sees a call in a viewable organization',
      role: 'custom',
      org: 'org-a',
      viewable: ['org-a'],
      expected: true,
    },
    {
      name: 'staff does not see another organization',
      role: 'custom',
      org: 'org-b',
      viewable: ['org-a'],
      expected: false,
    },
    {
      name: 'staff does not see a call without organization',
      role: 'custom',
      org: null,
      viewable: ['org-a'],
      expected: false,
    },
  ])('$name', ({ role, org, viewable, expected }) => {
    expect(
      canViewCallOrganization({
        actor: actor(role),
        organizationId: org,
        viewableOrganizationIds: viewable,
      }),
    ).toBe(expected);
  });
});
