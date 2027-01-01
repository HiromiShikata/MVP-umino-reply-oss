import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import { inquiryHandoffStaffNotify } from './InquiryHandoffStaffNotify';

type StaffHandoffNotice = { kind?: string; body: string; subject: string };

describe('inquiryHandoffStaffNotify', () => {
  expectTypeOf<Parameters<typeof inquiryHandoffStaffNotify>[0]['publicBaseUrl']>().toEqualTypeOf<string>();
  it('mails every recipient with the reason and inquiry path', async () => {
    const send = vi.fn<(notice: StaffHandoffNotice) => Promise<void>>().mockResolvedValue(undefined);
    const result = await inquiryHandoffStaffNotify({
      recipientRepository: {
        listNoticeRecipients: vi.fn().mockResolvedValue([
          { email: 'a@example.test', displayName: 'A' },
          { email: 'b@example.test', displayName: 'B' },
        ]),
      },
      mailPort: { send },
      publicBaseUrl: 'https://reply.example.test',
    })({ inquiryId: 'i-1', handoffReason: 'need help' });
    const firstCall = send.mock.calls[0];
    expect(firstCall).toBeDefined();
    if (firstCall === undefined) throw new Error('Expected a sent notice');
    expect(result).toBe(2);
    expect(send).toHaveBeenCalledTimes(2);
    for (const call of send.mock.calls) expect(call[0]).toMatchObject({ kind: 'staffHandoffNotice' });
    expect(firstCall[0].body).toBe('need help\nhttps://reply.example.test/inquiries/i-1');
    expect(firstCall[0].subject).not.toBe('');
  });
  it('returns zero without recipients', async () => {
    const send = vi.fn();
    expect(
      await inquiryHandoffStaffNotify({
        recipientRepository: { listNoticeRecipients: vi.fn().mockResolvedValue([]) },
        mailPort: { send },
        publicBaseUrl: 'https://reply.example.test',
      })({ inquiryId: 'i', handoffReason: 'r' }),
    ).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });
  it('sends all notices and rejects with AggregateError when one send fails', async () => {
    const rejection = new Error('mail failed');
    const send = vi
      .fn<(notice: StaffHandoffNotice) => Promise<void>>()
      .mockRejectedValueOnce(rejection)
      .mockResolvedValueOnce(undefined);
    await expect(
      inquiryHandoffStaffNotify({
        recipientRepository: {
          listNoticeRecipients: vi.fn().mockResolvedValue([
            { email: 'a', displayName: 'A' },
            { email: 'b', displayName: 'B' },
          ]),
        },
        mailPort: { send },
        publicBaseUrl: 'https://reply.example.test',
      })({ inquiryId: 'i', handoffReason: 'r' }),
    ).rejects.toMatchObject({ name: 'AggregateError', errors: [rejection] });
    expect(send).toHaveBeenCalledTimes(2);
  });
});
