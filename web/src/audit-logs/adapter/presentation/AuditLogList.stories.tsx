import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { AuditLogList } from './AuditLogList';

const meta: Meta<typeof AuditLogList> = {
  title: 'AuditLogs/AuditLogList',
  component: AuditLogList,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
};
export default meta;

export const Default: StoryObj<typeof AuditLogList> = {
  args: {
    data: { auditLogs: [], limit: 50, offset: 0 },
    message: null,
    query: { from: null, to: null, actorUserId: null, action: null, limit: 50, offset: 0 },
  },
};
