import type { Meta, StoryObj } from '@storybook/react-vite';
import { Card } from './Card';

const meta = { title: 'ui/Card', component: Card } satisfies Meta<typeof Card>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WithTitle: Story = { args: { title: 'アカウント', children: '内容' } };
export const WithoutTitle: Story = { args: { children: '内容' } };
