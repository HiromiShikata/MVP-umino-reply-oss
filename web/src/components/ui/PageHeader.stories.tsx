import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './Button';
import { PageHeader } from './PageHeader';

const meta = { title: 'ui/PageHeader', component: PageHeader } satisfies Meta<typeof PageHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

export const TitleOnly: Story = { args: { title: 'アカウント' } };
export const WithAction: Story = { args: { title: 'ロール', actions: <Button>追加</Button> } };
