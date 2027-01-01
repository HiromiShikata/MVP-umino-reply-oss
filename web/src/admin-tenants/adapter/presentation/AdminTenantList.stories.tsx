import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { AdminTenantList } from './AdminTenantList';

const meta: Meta<typeof AdminTenantList> = {
  title: 'Admin/TenantList',
  component: AdminTenantList,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
};
export default meta;

export const Default: StoryObj<typeof AdminTenantList> = {
  args: {
    tenants: [
      {
        id: '1',
        name: '株式会社星砂ラボ',
        status: 'active',
        createdAt: '2026-12-01T00:00:00.000Z',
        usage: { users: 1, inquiries: 8, calls: 2 },
      },
    ],
    message: null,
    loaded: true,
    onCreate: async () => true,
  },
};
