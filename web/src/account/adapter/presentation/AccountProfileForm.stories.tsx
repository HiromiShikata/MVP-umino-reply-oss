import type { Meta, StoryObj } from '@storybook/react-vite';
import { AccountProfileForm } from './AccountProfileForm';

const meta = {
  title: 'account/AccountProfileForm',
  component: AccountProfileForm,
  args: { displayName: 'オーナー', email: 'owner@example.com', onSubmit: () => undefined },
} satisfies Meta<typeof AccountProfileForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = { args: { state: { kind: 'idle' } } };
export const Saved: Story = { args: { state: { kind: 'changed' } } };
