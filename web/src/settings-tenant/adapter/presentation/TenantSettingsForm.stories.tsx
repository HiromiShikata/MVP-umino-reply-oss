import type { Meta, StoryObj } from '@storybook/react-vite';
import { TenantSettingsForm } from './TenantSettingsForm';

const meta = {
  title: 'settings-tenant/TenantSettingsForm',
  component: TenantSettingsForm,
  args: {
    draft: {
      companyName: 'サンプル株式会社',
      contactEmail: null,
      recordingRetentionDays: 30,
      transcriptRetentionDays: 90,
    },
    onDraftChange: () => undefined,
    usageYen: 1200,
    limitYen: 10000,
    saving: false,
    message: null,
    onSave: () => undefined,
  },
} satisfies Meta<typeof TenantSettingsForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const NearLimit: Story = { args: { usageYen: 9800 } };
