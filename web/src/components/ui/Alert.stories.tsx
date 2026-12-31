import type { Meta, StoryObj } from '@storybook/react-vite';
import { Alert, AlertDescription } from './Alert';

const meta = { title: 'ui/Alert', component: Alert } satisfies Meta<typeof Alert>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ErrorTone: Story = {
  args: {
    variant: 'destructive',
    className: 'border-0 bg-danger-bg text-danger-fg',
    children: <AlertDescription>メールアドレスかパスワードが正しくありません。</AlertDescription>,
  },
};
export const Success: Story = {
  args: {
    className: 'border-0 bg-soft text-on-soft',
    children: <AlertDescription>パスワードを変更しました。</AlertDescription>,
  },
};
