import { describe, expect, it } from 'vitest';
import type {
  NotificationDeliveryDueRecord,
  NotificationDeliveryRepository,
} from '../adapter-interface/repository/NotificationDeliveryRepository';
import { notificationDeliveryDispatch } from './NotificationDeliveryDispatch';

const dueRow = (id: string): NotificationDeliveryDueRecord => ({
  id,
  inquiryCallId: `call-${id}`,
  attemptCount: 0,
  destinationKind: 'email',
  emailAddress: `${id}@example.com`,
  webhookUrlEncrypted: null,
  destinationState: 'active',
  purpose: 'fictional inquiry',
  companyName: 'Fictional Company',
  personName: 'Fictional Person',
  callbackPhoneNumber: '+815000000001',
  callerPhoneNumber: '+816000000000',
  startedAt: '2026-12-28T00:00:00.000Z',
});

describe('notificationDeliveryDispatch', () => {
  it('settles every due row before rejecting for a row bookkeeping failure', async () => {
    const recorded: string[] = [];
    const repository: NotificationDeliveryRepository = {
      listDue: async () => [dueRow('one'), dueRow('two'), dueRow('three')],
      claim: async () => true,
      markDelivered: async ({ id }) => {
        if (id === 'one') throw new Error('failed to mark one delivered');
        await new Promise((resolve) => setTimeout(resolve, 20));
        recorded.push(id);
      },
      markAttemptFailed: async () => undefined,
      markStopped: async () => undefined,
      list: async () => ({ deliveries: [], total: 0 }),
    };

    await expect(
      notificationDeliveryDispatch({
        repository,
        runtime: {
          nowIso: () => '2026-12-28T00:02:00.000Z',
          newId: () => 'runtime-id',
          newSecret: () => 'runtime-secret',
          hashSecret: async (secret: string) => secret,
        },
        mail: { send: async () => undefined },
        fetch,
        webhookKey: undefined,
        publicBaseUrl: 'https://reply.example.test',
        senders: {
          slack: { send: async () => undefined },
          teams: { send: async () => undefined },
          google_chat: { send: async () => undefined },
        },
        crypto: { decrypt: async () => 'https://example.com/webhook' },
      })(),
    ).rejects.toThrow('failed to mark one delivered');

    expect(recorded).toEqual(['two', 'three']);
  });
});
