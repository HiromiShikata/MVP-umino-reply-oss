import type { Meta, StoryObj } from '@storybook/react-vite';
import { OrganizationManagement } from './OrganizationManagement';

const meta = {
  title: 'organizations/OrganizationManagement',
  component: OrganizationManagement,
  args: { loading: false, message: null, onWrite: () => Promise.resolve(true) },
} satisfies Meta<typeof OrganizationManagement>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { args: { organizations: [] } };
export const Flat: Story = {
  args: {
    organizations: [
      { id: 'org-hq', name: '本社', parentOrganizationId: null, userCount: 1 },
      { id: 'org-sales', name: '営業部', parentOrganizationId: 'org-hq', userCount: 3 },
    ],
  },
};
