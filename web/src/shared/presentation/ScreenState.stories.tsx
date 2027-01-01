import type { Meta, StoryObj } from '@storybook/react-vite';
import { Inbox } from '@/shared/presentation/LucideIcons';
import { ScreenState } from './ScreenState';

const meta = { title: 'Shared/ScreenState', component: ScreenState } satisfies Meta<typeof ScreenState>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Loading: Story = { args: { kind: 'loading' } };
export const Empty: Story = { args: { kind: 'empty', title: '招待中の利用者はいません', icon: Inbox } };
export const Forbidden: Story = {
  args: {
    kind: 'failure',
    failure: { status: 403, message: '権限エラー' },
    onBack: () => undefined,
    onReload: () => undefined,
  },
};
export const NotFound: Story = {
  args: {
    kind: 'failure',
    failure: { status: 404, message: '見つかりません' },
    onBack: () => undefined,
    onReload: () => undefined,
  },
};
export const CommunicationFailure: Story = {
  args: {
    kind: 'failure',
    failure: { status: 500, message: '通信に失敗しました' },
    onBack: () => undefined,
    onReload: () => undefined,
  },
};
