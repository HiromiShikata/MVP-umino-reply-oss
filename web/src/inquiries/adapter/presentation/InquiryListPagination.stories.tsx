import type { Meta, StoryObj } from '@storybook/react-vite';
import { InquiryListPagination } from './InquiryListPagination';

const onChange = () => undefined;

const meta = {
  title: 'inquiries/InquiryListPagination',
  component: InquiryListPagination,
} satisfies Meta<typeof InquiryListPagination>;
export default meta;
type Story = StoryObj<typeof meta>;

export const FirstPage: Story = { args: { page: 1, hasNextPage: true, onChange } };
export const LastPage: Story = { args: { page: 3, hasNextPage: false, onChange } };
