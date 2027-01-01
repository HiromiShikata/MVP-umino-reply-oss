import type { Meta, StoryObj } from '@storybook/react-vite';
import { CircleAlert, CircleCheck } from '@/shared/presentation/LucideIcons';
import { Badge } from './Badge';

const meta = { title: 'ui/Badge', component: Badge } satisfies Meta<typeof Badge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    children: (
      <>
        <CircleCheck aria-hidden="true" />
        対応済み
      </>
    ),
  },
};
export const Destructive: Story = {
  args: {
    variant: 'destructive',
    children: (
      <>
        <CircleAlert aria-hidden="true" />
        対応が必要
      </>
    ),
  },
};
export const Outline: Story = { args: { variant: 'outline', children: '下書き' } };
