import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './Button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from './Sheet';

const meta = { title: 'ui/Sheet', component: Sheet } satisfies Meta<typeof Sheet>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Open: Story = {
  render: () => (
    <Sheet defaultOpen>
      <SheetTrigger asChild>
        <Button variant="secondary">開く</Button>
      </SheetTrigger>
      <SheetContent aria-describedby={undefined}>
        <SheetHeader>
          <SheetTitle>詳細</SheetTitle>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  ),
};
