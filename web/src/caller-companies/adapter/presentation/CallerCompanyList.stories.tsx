import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { CallerCompanyList } from './CallerCompanyList';

const meta: Meta<typeof CallerCompanyList> = {
  title: 'CallerCompanies/CallerCompanyList',
  component: CallerCompanyList,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
};
export default meta;
export const Default: StoryObj<typeof CallerCompanyList> = {
  args: {
    callerCompanies: [
      {
        id: 'company-a',
        name: 'Blue Comet',
        industryId: 'industry-a',
        phoneNumbers: ['+81312340000', '+81312340001'],
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    industries: [{ id: 'industry-a', name: 'Fictional Retail' }],
    loading: false,
    message: null,
    onSave: async () => true,
    onDelete: async () => true,
  },
};
