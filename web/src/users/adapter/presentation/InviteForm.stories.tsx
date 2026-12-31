import type { Meta, StoryObj } from '@storybook/react-vite';
import { InviteForm } from './InviteForm';

const meta = {
  title: 'users/InviteForm',
  component: InviteForm,
  args: {
    roles: [
      { id: 'role-owner', name: 'Owner', kind: 'owner', permissions: [], userCount: 0 },
      { id: 'role-staff', name: '担当者', kind: 'custom', permissions: ['InquiryHandling'], userCount: 0 },
    ],
    error: null,
    onSubmit: async () => true,
  },
} satisfies Meta<typeof InviteForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const NothingEntered: Story = {};
export const Refused: Story = { args: { error: 'この操作を行う権限がありません。' } };
