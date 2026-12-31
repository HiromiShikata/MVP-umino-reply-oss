import type { Meta, StoryObj } from '@storybook/react-vite';
import { CallStatusChip } from './CallStatusChip';

const meta: Meta<typeof CallStatusChip> = {
  title: 'Calls/CallStatusChip',
  component: CallStatusChip,
};

export default meta;

type Story = StoryObj<typeof CallStatusChip>;

export const Handoff: Story = { args: { handoff: true, label: '引き継ぎ中' } };

export const Answered: Story = { args: { handoff: false, label: '回答済み' } };
