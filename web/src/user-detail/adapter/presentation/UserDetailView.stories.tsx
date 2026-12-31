import type { Meta, StoryObj } from '@storybook/react-vite';
import { UserDetailView } from './UserDetailView';

const organizations = [
  { id: 'org-hq', name: '本社' },
  { id: 'org-sales', name: '営業部' },
];

const meta = {
  title: 'user-detail/UserDetailView',
  component: UserDetailView,
  args: {
    email: 'staff@example.com',
    displayName: '担当者',
    suspended: false,
    roleId: 'role-staff',
    roles: [
      { id: 'role-owner', name: 'Owner' },
      { id: 'role-staff', name: '担当者' },
    ],
    onRoleChange: () => undefined,
    organizations,
    organizationIds: ['org-hq'],
    onToggleOrganization: () => undefined,
    viewableIds: ['org-sales'],
    onToggleViewable: () => undefined,
    message: null,
    busy: false,
    onToggleSuspension: () => undefined,
    onSave: () => undefined,
    backHref: '/users',
  },
} satisfies Meta<typeof UserDetailView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Active: Story = {};
export const Suspended: Story = { args: { suspended: true } };
export const Saved: Story = { args: { message: { tone: 'success', text: '保存しました。' } } };
