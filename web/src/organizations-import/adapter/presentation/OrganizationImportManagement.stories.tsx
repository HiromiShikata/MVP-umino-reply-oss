import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { OrganizationImportManagement } from './OrganizationImportManagement';

const meta: Meta<typeof OrganizationImportManagement> = {
  title: 'Organizations/OrganizationImport',
  component: OrganizationImportManagement,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
};
export default meta;

export const Default: StoryObj<typeof OrganizationImportManagement> = {
  args: { history: [], result: null, message: null, onSubmit: async () => {} },
};
