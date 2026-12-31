import type { Meta, StoryObj } from '@storybook/react-vite';
import { InvitationView } from './InvitationView';

const meta = {
  title: 'invitation/InvitationView',
  component: InvitationView,
  args: { kind: 'loading' },
} satisfies Meta<typeof InvitationView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Loading: Story = {};
export const Unavailable: Story = {
  args: { kind: 'unavailable', message: 'この招待は使えません。期限が過ぎたか、すでに使われています。' },
};
export const LongEmail: Story = {
  args: {
    kind: 'form',
    tenantName: '株式会社星砂ラボ',
    roleName: '担当者',
    email: 'new.member.with.a.very.long.local.part.for.layout.check@example-long-company-domain.co.jp',
    busy: false,
    error: null,
    onSubmit: () => undefined,
  },
};
export const Form: Story = {
  args: {
    kind: 'form',
    tenantName: '株式会社星砂ラボ',
    roleName: '担当者',
    email: 'new.member@example.com',
    busy: false,
    error: null,
    onSubmit: () => undefined,
  },
};
