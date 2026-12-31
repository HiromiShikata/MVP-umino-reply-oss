import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import type { MailMessage } from '../../domain/usecase/adapter-interface/MailPort';
import type { SqlClient } from '../repository/SqlClient';
import { mailInquiryHandoffNotifier } from './MailInquiryHandoffNotifier';

const sqlReturning = (row: { reason: string } | null) => {
  const first = vi.fn().mockResolvedValue(row);
  const sql = { all: vi.fn(), first, run: vi.fn() } as unknown as SqlClient;
  return { sql, first };
};

describe('mailInquiryHandoffNotifier', () => {
  expectTypeOf<Parameters<typeof mailInquiryHandoffNotifier>[0]['publicBaseUrl']>().toEqualTypeOf<string>();
  it("mails each staff recipient with the handoff reason of the tenant's inquiry", async () => {
    const { sql, first } = sqlReturning({ reason: 'need a quote' });
    const send = vi.fn<(message: MailMessage) => Promise<void>>().mockResolvedValue(undefined);
    const notifier = mailInquiryHandoffNotifier({
      sql,
      recipientRepository: {
        listNoticeRecipients: vi.fn().mockResolvedValue([{ email: 'staff@example.test', displayName: 'Staff' }]),
      },
      mailPort: { send },
      publicBaseUrl: 'https://reply.example.test',
    });

    await notifier.notify({ tenantId: 'tenant-1', inquiryId: 'inquiry-1' });

    expect(first.mock.calls[0]?.[1]).toEqual(['inquiry-1', 'tenant-1']);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[0]).toMatchObject({ kind: 'staffHandoffNotice', to: 'staff@example.test' });
    expect(send.mock.calls[0]?.[0].body).toBe('need a quote\nhttps://reply.example.test/inquiries/inquiry-1');
  });

  it('rejects when the handoff is not found for the tenant and sends nothing', async () => {
    const { sql } = sqlReturning(null);
    const send = vi.fn();
    const notifier = mailInquiryHandoffNotifier({
      sql,
      recipientRepository: { listNoticeRecipients: vi.fn().mockResolvedValue([]) },
      mailPort: { send },
      publicBaseUrl: 'https://reply.example.test',
    });

    await expect(notifier.notify({ tenantId: 'other', inquiryId: 'inquiry-1' })).rejects.toThrow(
      'inquiry handoff not found',
    );
    expect(send).not.toHaveBeenCalled();
  });
});
