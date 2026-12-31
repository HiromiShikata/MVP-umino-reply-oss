import { describe, expect, it } from 'vitest';
import type { Organization } from '../entity/organization/Organization';
import type { InquiryHandlingUser } from './InquiryVisibility';
import { inquiryHandlingUsers, inquiryViewableOrganizationIds } from './InquiryVisibility';

const organizations: readonly Organization[] = [
  { id: 'root', tenantId: 'tenant', parentOrganizationId: null, name: 'Root' },
  { id: 'child', tenantId: 'tenant', parentOrganizationId: 'root', name: 'Child' },
  { id: 'grandchild', tenantId: 'tenant', parentOrganizationId: 'child', name: 'Grandchild' },
  { id: 'other', tenantId: 'tenant', parentOrganizationId: null, name: 'Other' },
];

const user = (input: Partial<InquiryHandlingUser>): InquiryHandlingUser => ({
  userId: 'user',
  email: 'user@example.test',
  displayName: 'User',
  roleKind: 'custom',
  permissions: ['InquiryHandling'],
  viewableOrganizationIds: ['root'],
  ...input,
});

describe('inquiry visibility policy', () => {
  it.each([
    {
      name: 'keeps owners without permission or organization access',
      users: [user({ userId: 'owner', roleKind: 'owner', permissions: [], viewableOrganizationIds: [] })],
      inquiryOrganizationId: 'other',
      expected: ['owner'],
    },
    {
      name: 'keeps permitted users whose root includes the inquiry organization',
      users: [user({ userId: 'root-user' })],
      inquiryOrganizationId: 'grandchild',
      expected: ['root-user'],
    },
    {
      name: 'rejects users without permission and users below the inquiry organization',
      users: [
        user({ userId: 'no-permission', permissions: ['KnowledgeManagement'] }),
        user({ userId: 'child-user', viewableOrganizationIds: ['grandchild'] }),
      ],
      inquiryOrganizationId: 'root',
      expected: [],
    },
    {
      name: 'keeps owners and rejects non-owners for a null inquiry organization',
      users: [user({ userId: 'staff' }), user({ userId: 'owner', roleKind: 'owner' })],
      inquiryOrganizationId: null,
      expected: ['owner'],
    },
    {
      name: 'preserves input order',
      users: [user({ userId: 'second' }), user({ userId: 'first' })],
      inquiryOrganizationId: 'child',
      expected: ['second', 'first'],
    },
  ])('$name', ({ users, inquiryOrganizationId, expected }) => {
    expect(
      inquiryHandlingUsers({ users, organizations, inquiryOrganizationId }).map(
        (value: InquiryHandlingUser) => value.userId,
      ),
    ).toEqual(expected);
  });

  it.each([
    {
      name: 'returns null for an owner',
      actor: { userId: 'owner', tenantId: 'tenant', roleKind: 'owner' as const, permissions: [] },
      roots: [],
      expected: null,
    },
    {
      name: 'expands and sorts roots for a non-owner',
      actor: { userId: 'staff', tenantId: 'tenant', roleKind: 'custom' as const, permissions: ['InquiryHandling'] },
      roots: ['other', 'root'],
      expected: ['child', 'grandchild', 'other', 'root'],
    },
    {
      name: 'returns an empty list when no roots are viewable',
      actor: { userId: 'staff', tenantId: 'tenant', roleKind: 'custom' as const, permissions: [] },
      roots: [],
      expected: [],
    },
  ])('$name', ({ actor, roots, expected }) => {
    expect(inquiryViewableOrganizationIds({ actor, organizations, viewableOrganizationIds: roots })).toEqual(expected);
  });
});
