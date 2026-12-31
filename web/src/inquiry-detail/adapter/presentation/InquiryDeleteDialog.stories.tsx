import type { Meta, StoryObj } from '@storybook/react-vite';
import { InquiryDeleteDialog } from './InquiryDeleteDialog';

const meta = {
  title: 'inquiry-detail/InquiryDeleteDialog',
  component: InquiryDeleteDialog,
} satisfies Meta<typeof InquiryDeleteDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = { args: { onDelete: () => undefined } };
