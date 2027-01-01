import type { Meta, StoryObj } from '@storybook/react-vite';
import { InvitationForm } from './InvitationForm';

const meta = {
  title: 'invitation/InvitationForm',
  component: InvitationForm,
  args: { email: 'new.member@example.com', busy: false, error: null, onSubmit: () => undefined },
} satisfies Meta<typeof InvitationForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Busy: Story = { args: { busy: true } };
export const Failed: Story = { args: { error: 'この招待は使えません。期限が過ぎたか、すでに使われています。' } };
