import type { InquiryHandoffNotifier } from '../../domain/usecase/adapter-interface/InquiryHandoffNotifier';
import type { MailPort } from '../../domain/usecase/adapter-interface/MailPort';
import { inquiryHandoffStaffNotify } from '../../domain/usecase/inquiry/InquiryHandoffStaffNotify';
import type { InquiryNoticeRecipient } from '../repository/d1/D1InquiryNoticeRecipientRepository';
import type { SqlClient } from '../repository/SqlClient';

export const mailInquiryHandoffNotifier = (input: {
  readonly sql: SqlClient;
  readonly recipientRepository: {
    listNoticeRecipients(inquiryId: string): Promise<readonly InquiryNoticeRecipient[]>;
  };
  readonly mailPort: MailPort;
  readonly publicBaseUrl: string;
}): InquiryHandoffNotifier => ({
  async notify(handoff) {
    const row = await input.sql.first<{ reason: string }>(
      `SELECT h.reason AS reason FROM inquiry_handoffs h
       JOIN inquiries i ON i.id = h.inquiry_id
       WHERE h.inquiry_id = ? AND i.tenant_id = ?`,
      [handoff.inquiryId, handoff.tenantId],
    );
    if (row === null) {
      throw new Error('inquiry handoff not found for the tenant');
    }
    await inquiryHandoffStaffNotify({
      recipientRepository: input.recipientRepository,
      mailPort: input.mailPort,
      publicBaseUrl: input.publicBaseUrl,
    })({ inquiryId: handoff.inquiryId, handoffReason: row.reason });
  },
});
