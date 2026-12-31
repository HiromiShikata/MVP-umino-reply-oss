import type { Meta, StoryObj } from '@storybook/react-vite';
import { InquiryReplyForm } from './InquiryReplyForm';

const meta = {
  title: 'inquiry-detail/InquiryReplyForm',
  component: InquiryReplyForm,
} satisfies Meta<typeof InquiryReplyForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { args: { onSend: async () => true } };
