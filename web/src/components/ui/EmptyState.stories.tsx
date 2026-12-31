import type { Meta, StoryObj } from '@storybook/react-vite';
import { Inbox } from '@/shared/presentation/LucideIcons';
import { EmptyState } from './EmptyState';

const meta = { title: 'ui/EmptyState', component: EmptyState } satisfies Meta<typeof EmptyState>;
export default meta;
type Story = StoryObj<typeof meta>;

export const NoRecords: Story = {
  args: { icon: <Inbox aria-hidden="true" className="size-8" />, title: '問い合わせはまだありません' },
};
