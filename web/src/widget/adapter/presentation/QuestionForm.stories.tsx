import type { Meta, StoryObj } from '@storybook/react-vite';
import { QuestionForm } from './QuestionForm';

const meta = {
  title: 'widget/QuestionForm',
  component: QuestionForm,
  args: { disabled: false, onSubmit: () => undefined },
} satisfies Meta<typeof QuestionForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {};
export const Disabled: Story = { args: { disabled: true } };
