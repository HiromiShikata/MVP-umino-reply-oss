import type { Meta, StoryObj } from '@storybook/react-vite';
import { MessageBubble } from './MessageBubble';

const meta = { title: 'widget/MessageBubble', component: MessageBubble } satisfies Meta<typeof MessageBubble>;
export default meta;
type Story = StoryObj<typeof meta>;

export const FromVisitor: Story = {
  args: {
    message: { id: 'v1', sender: 'visitor', body: '毎週プランの料金はいくらですか。', citedKnowledgeTitles: [] },
  },
};
export const FromAi: Story = {
  args: {
    message: {
      id: 'a1',
      sender: 'ai',
      body: '毎週プランは月19万円です。',
      citedKnowledgeTitles: ['顧問契約の内容と料金', '請求の方法'],
    },
  },
};
export const FromStaff: Story = {
  args: {
    message: { id: 's1', sender: 'staff', body: 'お見積もりを作成してご連絡します。', citedKnowledgeTitles: [] },
  },
};
export const Pending: Story = {
  args: { message: { id: 'pending-answer', sender: 'ai', body: '', citedKnowledgeTitles: [] } },
};
