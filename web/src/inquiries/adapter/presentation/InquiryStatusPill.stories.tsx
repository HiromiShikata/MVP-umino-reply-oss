import type { Meta, StoryObj } from '@storybook/react-vite';
import { InquiryStatusPill } from './InquiryStatusPill';

const meta = { title: 'inquiries/InquiryStatusPill', component: InquiryStatusPill } satisfies Meta<
  typeof InquiryStatusPill
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Todo: Story = { args: { status: 'todo' } };
export const Handoff: Story = { args: { status: 'handoff' } };
export const Done: Story = { args: { status: 'done' } };
export const Answered: Story = { args: { status: 'answered' } };
