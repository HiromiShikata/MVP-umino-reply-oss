import type { Meta, StoryObj } from '@storybook/react-vite';
import { TenantScreenForbidden } from './TenantScreenForbidden';

const meta: Meta<typeof TenantScreenForbidden> = {
  title: 'Shared/TenantScreenForbidden',
  component: TenantScreenForbidden,
};
export default meta;

export const Default: StoryObj<typeof TenantScreenForbidden> = { args: { title: 'ロール' } };
