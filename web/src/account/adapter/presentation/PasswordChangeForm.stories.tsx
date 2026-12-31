import type { Meta, StoryObj } from '@storybook/react-vite';
import { PasswordChangeForm } from './PasswordChangeForm';

const meta = {
  title: 'account/PasswordChangeForm',
  component: PasswordChangeForm,
  args: { onSubmit: () => undefined },
} satisfies Meta<typeof PasswordChangeForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = { args: { state: { kind: 'idle' } } };
export const Changed: Story = { args: { state: { kind: 'changed' } } };
