import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { AdminTenantDetail } from './AdminTenantDetail';

const meta: Meta<typeof AdminTenantDetail> = {
  title: 'Admin/TenantDetail',
  component: AdminTenantDetail,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
};
export default meta;

export const Default: StoryObj<typeof AdminTenantDetail> = {
  args: {
    tenant: { id: '1', name: '株式会社星砂ラボ', status: 'active', createdAt: '2026-12-01T00:00:00.000Z' },
    usage: { users: 1, organizations: 1, inquiries: 8, calls: 2, callDurationSeconds: 115, answerDocuments: 15 },
    aiUsage: { monthYen: 0, capYen: 10000 },
    message: null,
    phoneNumbers: [{ id: 'line-1', phoneNumber: '+815000000000' }],
    onRegisterPhoneNumber: async () => {},
    onRemovePhoneNumber: async () => {},
    onStatus: async () => {},
    expiredOwnerInvitation: null,
    resendingOwnerInvitation: false,
    onResendOwnerInvitation: async () => {},
  },
};

export const ExpiredOwnerInvitation: StoryObj<typeof AdminTenantDetail> = {
  args: {
    ...Default.args,
    expiredOwnerInvitation: { email: 'owner@example.com', expiresAt: '2026-12-28T00:00:00.000Z' },
  },
};
