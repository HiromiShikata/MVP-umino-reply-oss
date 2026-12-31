import type { Meta, StoryObj } from '@storybook/react-vite';
import { InquiryHandoffPanel } from './InquiryHandoffPanel';

const inquiry = {
  id: 'inquiry-1',
  channel: 'web',
  status: 'todo',
  createdAt: '2026-12-28T11:58:00.000Z',
  organizationId: null,
  organizationName: null,
  assignee: null,
  question: 'サービスの導入にはどのくらいの期間がかかりますか',
  handoffReason: null,
} as const;

const base = {
  inquiry,
  candidates: [{ userId: 'user-1', displayName: '担当者' }],
  currentUserId: 'user-1',
  onAssigneeChange: () => undefined,
  onHandoffStatusChange: () => undefined,
};

const meta = {
  title: 'inquiry-detail/InquiryHandoffPanel',
  component: InquiryHandoffPanel,
} satisfies Meta<typeof InquiryHandoffPanel>;
export default meta;
type Story = StoryObj<typeof meta>;

export const NoHandoff: Story = { args: { ...base, handoff: null } };
export const Waiting: Story = {
  args: {
    ...base,
    handoff: { reason: '回答情報にない', contactEmail: 'visitor@example.test', contactPhone: null, status: 'waiting' },
  },
};
