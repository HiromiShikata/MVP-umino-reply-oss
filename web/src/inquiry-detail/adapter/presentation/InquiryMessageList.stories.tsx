import type { Meta, StoryObj } from '@storybook/react-vite';
import { InquiryMessageList } from './InquiryMessageList';

const meta = {
  title: 'inquiry-detail/InquiryMessageList',
  component: InquiryMessageList,
} satisfies Meta<typeof InquiryMessageList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Conversation: Story = {
  args: {
    onReportError: () => undefined,
    messages: [
      {
        id: 'message-1',
        sender: 'visitor',
        body: 'サービスの導入にはどのくらいの期間がかかりますか',
        createdAt: '2026-12-28T11:58:00.000Z',
        citedKnowledgeDocuments: [],
      },
      {
        id: 'message-2',
        sender: 'ai',
        body: 'こちらではお答えできないため、担当者からご連絡します。メールアドレスか電話番号をお聞かせください。',
        createdAt: '2026-12-28T15:00:00.000Z',
        citedKnowledgeDocuments: [{ id: 'document-1', title: '導入の流れ', status: 'published' }],
      },
    ],
  },
};
