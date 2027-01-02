import type { Meta, StoryObj } from '@storybook/react-vite';
import { IndustryForm } from './IndustryForm';

const meta: Meta<typeof IndustryForm> = { title: 'Industries/IndustryForm', component: IndustryForm };
export default meta;
export const Default: StoryObj<typeof IndustryForm> = {
  args: { industry: null, onCancel: () => undefined, onSave: async () => true },
};
