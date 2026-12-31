import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { RoleForm } from './RoleForm';

const meta: Meta<typeof RoleForm> = {
  title: 'Roles/RoleForm',
  component: RoleForm,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
};
export default meta;

export const Default: StoryObj<typeof RoleForm> = {
  args: { role: null, held: ['InquiryHandling', 'RoleManagement'], message: null, onSave: async () => true },
};
export const NameMissing: StoryObj<typeof RoleForm> = {
  args: { role: null, held: ['InquiryHandling', 'RoleManagement'], message: null, onSave: async () => true },
};
