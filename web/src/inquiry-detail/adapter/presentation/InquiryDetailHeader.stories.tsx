import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { InquiryDetailHeader } from './InquiryDetailHeader';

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

const meta = {
  title: 'inquiry-detail/InquiryDetailHeader',
  component: InquiryDetailHeader,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
} satisfies Meta<typeof InquiryDetailHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Web: Story = { args: { inquiry } };
export const Phone: Story = { args: { inquiry: { ...inquiry, channel: 'phone' } } };
