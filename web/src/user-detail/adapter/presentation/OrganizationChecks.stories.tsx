import type { Meta, StoryObj } from '@storybook/react-vite';
import { OrganizationChecks } from './OrganizationChecks';

const meta = {
  title: 'user-detail/OrganizationChecks',
  component: OrganizationChecks,
  args: {
    label: '所属組織',
    organizations: [
      { id: 'org-hq', name: '本社' },
      { id: 'org-sales', name: '営業部' },
    ],
    selected: ['org-hq'],
    onToggle: () => undefined,
  },
} satisfies Meta<typeof OrganizationChecks>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
