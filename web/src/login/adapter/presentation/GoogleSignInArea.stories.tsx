import type { Meta, StoryObj } from '@storybook/react-vite';
import { GoogleSignInArea } from './GoogleSignInArea';

const meta = {
  title: 'login/GoogleSignInArea',
  component: GoogleSignInArea,
} satisfies Meta<typeof GoogleSignInArea>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
