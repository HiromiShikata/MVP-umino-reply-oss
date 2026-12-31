import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { InquiryList } from './InquiryList';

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
  title: 'inquiries/InquiryList',
  component: InquiryList,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
} satisfies Meta<typeof InquiryList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WithInquiries: Story = { args: { loading: false, error: null, filtered: false, inquiries: [inquiry] } };
export const Empty: Story = { args: { loading: false, error: null, filtered: false, inquiries: [] } };
export const Loading: Story = { args: { loading: true, error: null, filtered: false, inquiries: [] } };
export const Failed: Story = {
  args: {
    loading: false,
    error: { status: 500, message: '通信に失敗しました。もう一度お試しください。' },
    filtered: false,
    inquiries: [],
  },
};
