import type { Meta, StoryObj } from '@storybook/react-vite';
import { EmbedSnippet } from './EmbedSnippet';

const meta = {
  title: 'widget/EmbedSnippet',
  component: EmbedSnippet,
  args: { snippet: '<script src="https://example.test/w/sample-site/embed.js" defer></script>' },
} satisfies Meta<typeof EmbedSnippet>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
