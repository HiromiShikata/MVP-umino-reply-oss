import type { Meta, StoryObj } from '@storybook/react-vite';
import { WebSettingsForm } from './WebSettingsForm';

const meta = {
  title: 'settings-web/WebSettingsForm',
  component: WebSettingsForm,
  args: {
    draft: {
      siteCode: 'site-example-0001',
      allowedOrigins: ['https://sample-kobo.example.com'],
      acceptingState: 'accepting',
      organizationId: null,
    },
    onDraftChange: () => undefined,
    addError: null,
    onAddOrigin: () => undefined,
    saving: false,
    message: null,
    onSave: () => undefined,
    organizations: [],
  },
} satisfies Meta<typeof WebSettingsForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Accepting: Story = {};
export const Paused: Story = {
  args: {
    draft: { siteCode: 'site-example-0001', allowedOrigins: [], acceptingState: 'paused', organizationId: null },
  },
};
export const AddOriginError: Story = { args: { addError: 'このサイトは既に追加されています。' } };
export const Saved: Story = { args: { message: { tone: 'success', text: '保存しました。' } } };
