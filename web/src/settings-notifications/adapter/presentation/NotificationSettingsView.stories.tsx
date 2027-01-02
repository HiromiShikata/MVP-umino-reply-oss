import type { Meta, StoryObj } from '@storybook/react';
import { NotificationSettingsView } from './NotificationSettingsView';

const meta = { title: 'Settings/NotificationSettingsView', component: NotificationSettingsView } satisfies Meta<
  typeof NotificationSettingsView
>;
export default meta;
export const Default: StoryObj<typeof meta> = {
  args: {
    destinations: [
      {
        id: 'destination-1',
        kind: 'email',
        name: 'Example destination',
        emailAddress: 'notice@example.com',
        webhookUrlTail: null,
        state: 'active',
        createdAt: '2026-12-28T00:00:00.000Z',
      },
    ],
    deliveries: [
      {
        id: 'delivery-1',
        callId: 'call-1',
        destinationId: 'destination-1',
        destinationName: 'Example destination',
        destinationKind: 'email',
        state: 'delivered',
        attemptCount: 1,
        failure: null,
        callStartedAt: '2026-12-28T00:00:00.000Z',
        updatedAt: '2026-12-28T00:01:00.000Z',
      },
    ],
    webhookRegistrationAvailable: true,
    errorMessage: null,
    onCreate: () => undefined,
    onTest: () => undefined,
    onStateChange: () => undefined,
  },
};
