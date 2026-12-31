import type { Meta, StoryObj } from '@storybook/react-vite';
import { Plus } from '@/shared/presentation/LucideIcons';
import { Button } from './Button';

const meta = { title: 'ui/Button', component: Button } satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Primary: Story = { args: { children: 'ログイン' } };
export const Secondary: Story = { args: { variant: 'secondary', children: 'キャンセル' } };
export const Destructive: Story = { args: { variant: 'destructive', children: '利用を停止' } };
export const WithIcon: Story = {
  args: {
    children: (
      <>
        <Plus aria-hidden="true" />
        ロールを追加
      </>
    ),
  },
};
export const Disabled: Story = { args: { disabled: true, children: '保存' } };
