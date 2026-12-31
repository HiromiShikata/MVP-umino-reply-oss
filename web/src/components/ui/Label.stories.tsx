import type { Meta, StoryObj } from '@storybook/react-vite';
import { Input } from './Input';
import { Label } from './Label';

const meta = { title: 'ui/Label', component: Label } satisfies Meta<typeof Label>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WithInput: Story = {
  args: {
    className: 'flex flex-col gap-2 text-[15px] font-bold text-text',
    children: (
      <>
        <span>表示名</span>
        <Input aria-label="表示名" />
      </>
    ),
  },
};
