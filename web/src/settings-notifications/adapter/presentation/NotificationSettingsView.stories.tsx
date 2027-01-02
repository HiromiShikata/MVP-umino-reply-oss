import type { Meta, StoryObj } from '@storybook/react-vite';
import { NotificationSettingsView } from './NotificationSettingsView';

const destinations = [
  {
    id: 'destination-1',
    kind: 'email' as const,
    name: '営業メール',
    emailAddress: 'notice@example.com',
    webhookUrlTail: null,
    state: 'active' as const,
    createdAt: '2026-12-28T00:00:00.000Z',
  },
  {
    id: 'destination-2',
    kind: 'slack' as const,
    name: '営業Slack',
    emailAddress: null,
    webhookUrlTail: 'cret',
    state: 'stopped' as const,
    createdAt: '2026-12-28T00:00:00.000Z',
  },
  {
    id: 'destination-3',
    kind: 'teams' as const,
    name: '営業Teams',
    emailAddress: null,
    webhookUrlTail: 'ams',
    state: 'active' as const,
    createdAt: '2026-12-28T00:00:00.000Z',
  },
  {
    id: 'destination-4',
    kind: 'google_chat' as const,
    name: '営業Chat',
    emailAddress: null,
    webhookUrlTail: 'hat',
    state: 'active' as const,
    createdAt: '2026-12-28T00:00:00.000Z',
  },
];

const deliveries = [
  {
    id: 'delivery-pending',
    callId: 'call-pending',
    destinationId: 'destination-1',
    destinationName: '営業メール',
    destinationKind: 'email' as const,
    state: 'pending' as const,
    attemptCount: 0,
    failure: null,
    callStartedAt: '2026-12-28T00:05:00.000Z',
    updatedAt: '2026-12-28T00:05:00.000Z',
  },
  {
    id: 'delivery-delivered',
    callId: 'call-delivered',
    destinationId: 'destination-1',
    destinationName: '営業メール',
    destinationKind: 'email' as const,
    state: 'delivered' as const,
    attemptCount: 1,
    failure: null,
    callStartedAt: '2026-12-28T01:06:00.000Z',
    updatedAt: '2026-12-28T01:06:00.000Z',
  },
  {
    id: 'delivery-failed',
    callId: 'call-failed',
    destinationId: 'destination-1',
    destinationName: '営業メール',
    destinationKind: 'email' as const,
    state: 'failed' as const,
    attemptCount: 2,
    failure: 'mail_error',
    callStartedAt: '2026-12-28T02:07:00.000Z',
    updatedAt: '2026-12-28T02:07:00.000Z',
  },
];

const meta = {
  title: 'settings-notifications/NotificationSettingsView',
  component: NotificationSettingsView,
  args: {
    destinations,
    deliveries,
    webhookRegistrationAvailable: true,
    errorMessage: null,
    testResult: null,
    onCreate: () => undefined,
    onTest: () => undefined,
    onStateChange: () => undefined,
  },
} satisfies Meta<typeof NotificationSettingsView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const AllStates: Story = {};
export const TestSuccess: Story = {
  args: { testResult: { destinationId: 'destination-1', delivered: true, failure: null } },
};
export const TestFailure: Story = {
  args: { testResult: { destinationId: 'destination-1', delivered: false, failure: 'mail_error' } },
};
export const Empty: Story = { args: { destinations: [], deliveries: [] } };
export const RegistrationUnavailable: Story = {
  args: { webhookRegistrationAvailable: false, errorMessage: '登録できません' },
};
