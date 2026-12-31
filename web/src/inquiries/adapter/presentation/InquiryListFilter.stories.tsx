import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { InquiryListFilter } from './InquiryListFilter';

const counts = { todo: 3, handoff: 1, done: 12, answered: 48 };
const onChange = () => undefined;

const meta = {
  title: 'inquiries/InquiryListFilter',
  component: InquiryListFilter,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
} satisfies Meta<typeof InquiryListFilter>;
export default meta;
type Story = StoryObj<typeof meta>;

export const All: Story = {
  args: { state: { status: 'all', channel: 'all', query: '', assignee: 'all', page: 1 }, counts, onChange },
};
export const Todo: Story = {
  args: { state: { status: 'todo', channel: 'web', query: '', assignee: 'all', page: 1 }, counts, onChange },
};
