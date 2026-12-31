import type { Meta, StoryObj } from '@storybook/react-vite';
import { WidgetFrame } from './WidgetFrame';

const meta = {
  title: 'widget/WidgetFrame',
  component: WidgetFrame,
  args: { children: <p className="p-4 text-sm">widget content</p> },
} satisfies Meta<typeof WidgetFrame>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
