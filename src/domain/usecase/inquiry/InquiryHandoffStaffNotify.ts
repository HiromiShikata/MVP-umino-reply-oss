import type { MailPort } from '../adapter-interface/MailPort';

interface RecipientRepository {
  listNoticeRecipients(inquiryId: string): Promise<readonly { readonly email: string; readonly displayName: string }[]>;
}

export const inquiryHandoffStaffNotify =
  (deps: {
    readonly recipientRepository: RecipientRepository;
    readonly mailPort: MailPort;
    readonly publicBaseUrl: string;
    readonly recipientFilter?: (
      recipients: readonly { readonly email: string; readonly displayName: string }[],
    ) => Promise<readonly { readonly email: string; readonly displayName: string }[]>;
  }) =>
  async (input: { readonly inquiryId: string; readonly handoffReason: string }): Promise<number> => {
    const listed = await deps.recipientRepository.listNoticeRecipients(input.inquiryId);
    const recipients = deps.recipientFilter === undefined ? listed : await deps.recipientFilter(listed);
    const errors: unknown[] = [];
    let sent = 0;
    await Promise.all(
      recipients.map(async (recipient) => {
        try {
          await deps.mailPort.send({
            kind: 'staffHandoffNotice',
            to: recipient.email,
            subject: '問い合わせの引き継ぎ',
            body: `${input.handoffReason}\n${deps.publicBaseUrl}/inquiries/${input.inquiryId}`,
          });
          sent += 1;
        } catch (error) {
          errors.push(error);
        }
      }),
    );
    if (errors.length > 0) throw new AggregateError(errors);
    return sent;
  };
