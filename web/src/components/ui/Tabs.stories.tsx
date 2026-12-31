import type { Meta, StoryObj } from '@storybook/react-vite';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './Tabs';

const meta = { title: 'ui/Tabs', component: Tabs } satisfies Meta<typeof Tabs>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Tabs defaultValue="web">
      <TabsList>
        <TabsTrigger value="web">Web</TabsTrigger>
        <TabsTrigger value="phone">電話</TabsTrigger>
      </TabsList>
      <TabsContent value="web">Web の応答</TabsContent>
      <TabsContent value="phone">電話の応答</TabsContent>
    </Tabs>
  ),
};
