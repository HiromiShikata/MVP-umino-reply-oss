import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { IndustryList } from './IndustryList';

const meta: Meta<typeof IndustryList> = {
  title: 'Industries/IndustryList',
  component: IndustryList,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
};
export default meta;
export const Default: StoryObj<typeof IndustryList> = {
  args: {
    industries: [{ id: 'industry-a', name: 'Fictional Retail' }],
    loading: false,
    message: null,
    onSave: async () => true,
    onDelete: async () => true,
  },
};
