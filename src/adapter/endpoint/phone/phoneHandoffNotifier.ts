import type { InquiryHandoffNotifier } from '../../../domain/usecase/adapter-interface/InquiryHandoffNotifier';
import type { RuntimePort } from '../../../domain/usecase/adapter-interface/RuntimePort';
import { d1OutboxMailPort } from '../../mail/D1OutboxMailPort';
import { mailInquiryHandoffNotifier } from '../../mail/MailInquiryHandoffNotifier';
import { d1InquiryNoticeRecipientRepository } from '../../repository/d1/D1InquiryNoticeRecipientRepository';
import type { SqlClient } from '../../repository/SqlClient';

export const phoneHandoffNotifier = (input: {
  readonly sql: SqlClient;
  readonly runtime: RuntimePort;
  readonly publicBaseUrl: string;
}): InquiryHandoffNotifier =>
  mailInquiryHandoffNotifier({
    sql: input.sql,
    recipientRepository: d1InquiryNoticeRecipientRepository({ sql: input.sql }),
    mailPort: d1OutboxMailPort({ sql: input.sql, runtime: input.runtime }),
    publicBaseUrl: input.publicBaseUrl,
  });
