import type { Meta, StoryObj } from '@storybook/react-vite';
import { HandoffForm } from './HandoffForm';

const meta = {
  title: 'widget/HandoffForm',
  component: HandoffForm,
  args: { state: 'idle', onSubmit: () => undefined },
} satisfies Meta<typeof HandoffForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {};
export const NoContact: Story = {};
export const Sending: Story = { args: { state: 'sending' } };
export const Failed: Story = { args: { state: 'failed' } };
export const Sent: Story = { args: { state: 'sent' } };
