import type { Meta, StoryObj } from '@storybook/react-vite';
import { UsersListView } from './UsersListView';

const meta = {
  title: 'users/UsersListView',
  component: UsersListView,
  args: {
    tab: 'users',
    onTabChange: () => undefined,
    userCount: 2,
    query: '',
    onQueryChange: () => undefined,
    organizationId: '',
    onOrganizationChange: () => undefined,
    inviteError: null,
    onInvite: async () => true,
    userHref: (userId: string) => `/users/${userId}`,
    importHref: '/users/import',
    roles: [
      { id: 'role-owner', name: 'Owner', kind: 'owner', permissions: [], userCount: 0 },
      { id: 'role-staff', name: '担当者', kind: 'custom', permissions: [], userCount: 0 },
    ],
    organizations: [
      { id: 'org-hq', name: '本社', parentOrganizationId: null, userCount: 0 },
      { id: 'org-sales', name: '営業部', parentOrganizationId: 'org-hq', userCount: 0 },
    ],
    users: [
      {
        id: 'u1',
        email: 'owner@example.com',
        displayName: 'オーナー',
        roleId: 'role-owner',
        roleKind: 'owner',
        status: 'active',
        roleName: 'Owner',
        organizationNames: ['本社'],
      },
      {
        id: 'u2',
        email: 'staff@example.com',
        displayName: '担当者',
        roleId: 'role-staff',
        roleKind: 'custom',
        status: 'suspended',
        roleName: '担当者',
        organizationNames: [],
      },
    ],
    invitations: [
      {
        id: 'i1',
        email: 'new.member@example.com',
        roleId: 'role-staff',
        roleName: '担当者',
        expiresAt: '2027-01-01T07:19:15.000Z',
        status: 'pending',
      },
      {
        id: 'i2',
        email: 'expired.member@example.com',
        roleId: 'role-staff',
        roleName: '担当者',
        expiresAt: '2026-12-28T07:19:15.000Z',
        status: 'expired',
      },
    ],
  },
} satisfies Meta<typeof UsersListView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Users: Story = {};
export const Invitations: Story = { args: { tab: 'invitations' } };
export const Empty: Story = { args: { users: [], userCount: 0 } };
