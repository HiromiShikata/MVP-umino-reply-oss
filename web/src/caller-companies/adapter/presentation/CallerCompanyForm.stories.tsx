import type { Meta, StoryObj } from '@storybook/react-vite';
import { CallerCompanyForm } from './CallerCompanyForm';

const meta: Meta<typeof CallerCompanyForm> = {
  title: 'CallerCompanies/CallerCompanyForm',
  component: CallerCompanyForm,
};
export default meta;
export const Default: StoryObj<typeof CallerCompanyForm> = {
  args: {
    company: null,
    industries: [{ id: 'industry-a', name: 'Fictional Retail' }],
    onCancel: () => undefined,
    onSave: async () => true,
  },
};
