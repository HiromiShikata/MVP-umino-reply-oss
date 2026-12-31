import type { Meta, StoryObj } from '@storybook/react-vite';
import { Input } from './Input';

const meta = { title: 'ui/Input', component: Input, args: { 'aria-label': 'メールアドレス' } } satisfies Meta<
  typeof Input
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { args: { type: 'email', placeholder: 'name@example.com' } };
export const Disabled: Story = { args: { disabled: true } };
export const Invalid: Story = { args: { 'aria-invalid': true } };
