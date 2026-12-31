import type { Meta, StoryObj } from '@storybook/react-vite';
import { LoginForm } from './LoginForm';

const meta = {
  title: 'login/LoginForm',
  component: LoginForm,
  args: { onSubmit: () => undefined },
} satisfies Meta<typeof LoginForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = { args: { state: { kind: 'idle' } } };
export const Submitting: Story = { args: { state: { kind: 'submitting' } } };
export const Failed: Story = {
  args: { state: { kind: 'failed', message: 'メールアドレスかパスワードが正しくありません。' } },
};
