import type { Meta, StoryObj } from '@storybook/react-vite';
import { BotSettingsForm } from './BotSettingsForm';

const meta = {
  title: 'settings-bot/BotSettingsForm',
  component: BotSettingsForm,
  args: {
    draft: {
      botName: 'Stellar Dune Reply',
      companyName: '株式会社星砂ラボ',
      iconDataUrl: null,
      accentColor: '#2F5E9E',
      firstGreeting: 'ご用件をお聞かせください。',
    },
    onDraftChange: () => undefined,
    iconError: null,
    onIconSelected: () => undefined,
    saving: false,
    message: null,
    onSave: () => undefined,
  },
} satisfies Meta<typeof BotSettingsForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const IconRejected: Story = {
  args: { iconError: 'アイコンは PNG、JPEG、WebP の画像にしてください。' },
};
export const Saved: Story = { args: { message: { tone: 'success', text: '保存しました。' } } };
