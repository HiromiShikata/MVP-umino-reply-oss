import type { Meta, StoryObj } from '@storybook/react-vite';
import { TenantStatusBadge } from './TenantStatusBadge';

const meta: Meta<typeof TenantStatusBadge> = {
  title: 'Admin/TenantStatusBadge',
  component: TenantStatusBadge,
};
export default meta;

export const Active: StoryObj<typeof TenantStatusBadge> = {
  args: { status: 'active' },
};

export const Suspended: StoryObj<typeof TenantStatusBadge> = {
  args: { status: 'suspended' },
};
