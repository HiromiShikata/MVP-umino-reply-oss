import type { Meta, StoryObj } from '@storybook/react-vite';
import { PhoneNumberAssignmentSection } from './PhoneNumberAssignmentSection';

const meta = {
  title: 'settings-phone/PhoneNumberAssignmentSection',
  component: PhoneNumberAssignmentSection,
  args: {
    assignment: {
      phoneNumber: '+815000000001',
      assignedAt: '2027-01-01T00:00:00.000Z',
    },
  },
} satisfies Meta<typeof PhoneNumberAssignmentSection>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
