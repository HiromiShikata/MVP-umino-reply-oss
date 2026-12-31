import type { Meta, StoryObj } from '@storybook/react-vite';
import { Avatar, AvatarFallback } from './Avatar';

const meta = { title: 'ui/Avatar', component: Avatar } satisfies Meta<typeof Avatar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Fallback: Story = {
  render: () => (
    <Avatar>
      <AvatarFallback>海</AvatarFallback>
    </Avatar>
  ),
};
