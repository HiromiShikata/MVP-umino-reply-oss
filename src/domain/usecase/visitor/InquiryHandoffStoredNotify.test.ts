import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InquiryHandoffNotifier } from '../adapter-interface/InquiryHandoffNotifier';
import { inquiryHandoffStoredNotify } from './InquiryHandoffStoredNotify';

const HANDOFF = { tenantId: 'tenant-1', inquiryId: 'inquiry-1' };

afterEach(() => {
  vi.restoreAllMocks();
});

describe('inquiryHandoffStoredNotify', () => {
  it.each([
    { notifier: null, expectedCalls: 0 },
    { notifier: { notify: vi.fn<InquiryHandoffNotifier['notify']>() }, expectedCalls: 1 },
  ])(
    'resolves with $expectedCalls notification calls when a notifier is $notifier',
    async ({ notifier, expectedCalls }) => {
      await inquiryHandoffStoredNotify(notifier, HANDOFF);
      expect(notifier === null ? 0 : notifier.notify.mock.calls.length).toBe(expectedCalls);
    },
  );

  it('passes the handoff to the notifier once', async () => {
    const notifier: InquiryHandoffNotifier = { notify: vi.fn().mockResolvedValue(undefined) };

    await inquiryHandoffStoredNotify(notifier, HANDOFF);

    expect(notifier.notify).toHaveBeenCalledOnce();
    expect(notifier.notify).toHaveBeenCalledWith(HANDOFF);
  });

  it.each([{ error: new Error('mail unavailable') }, { error: 'mail unavailable' }])(
    'resolves and logs the inquiry id and error message when notify rejects with $error',
    async ({ error }) => {
      const notifier: InquiryHandoffNotifier = { notify: vi.fn().mockRejectedValue(error) };
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

      await expect(inquiryHandoffStoredNotify(notifier, HANDOFF)).resolves.toBeUndefined();

      expect(consoleError).toHaveBeenCalledTimes(1);
      expect(consoleError.mock.calls[0]?.[0]).toContain(HANDOFF.inquiryId);
      expect(consoleError.mock.calls[0]?.[0]).toContain(error instanceof Error ? error.message : error);
    },
  );
});
