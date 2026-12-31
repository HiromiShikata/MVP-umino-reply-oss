import type { Meta, StoryObj } from '@storybook/react-vite';
import { CallAssigneeSelect } from './CallAssigneeSelect';

const meta = {
  title: 'Call/CallAssigneeSelect',
  component: CallAssigneeSelect,
} satisfies Meta<typeof CallAssigneeSelect>;

export default meta;

export const Unassigned: StoryObj<typeof meta> = {
  args: {
    assignee: null,
    candidates: [{ userId: 'user-owner', displayName: '山田花子' }],
    onAssigneeChange: () => undefined,
  },
};
