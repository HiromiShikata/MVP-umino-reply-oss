import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { RoleList } from './RoleList';

const meta: Meta<typeof RoleList> = {
  title: 'Roles/RoleList',
  component: RoleList,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
};
export default meta;

export const Default: StoryObj<typeof RoleList> = {
  args: {
    roles: [{ id: '1', name: 'Owner', kind: 'owner', permissions: [], userCount: 1 }],
    loading: false,
    message: null,
    onDelete: async () => true,
  },
};
