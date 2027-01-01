import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './Button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './DropdownMenu';

const meta = { title: 'ui/DropdownMenu', component: DropdownMenu } satisfies Meta<typeof DropdownMenu>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Open: Story = {
  render: () => (
    <DropdownMenu defaultOpen>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary">操作</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem>編集</DropdownMenuItem>
        <DropdownMenuItem>削除</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ),
};
