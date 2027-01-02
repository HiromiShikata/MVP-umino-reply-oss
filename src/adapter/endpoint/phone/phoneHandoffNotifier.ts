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
  readonly skipNotificationDestinationEmails?: boolean;
}): InquiryHandoffNotifier =>
  (() => {
    const notifier = mailInquiryHandoffNotifier({
      sql: input.sql,
      recipientRepository: d1InquiryNoticeRecipientRepository({ sql: input.sql }),
      mailPort: d1OutboxMailPort({ sql: input.sql, runtime: input.runtime }),
      publicBaseUrl: input.publicBaseUrl,
      recipientFilter: async (recipients, tenantId) => {
        const active = await input.sql.all<{ email_address: string }>(
          "SELECT email_address FROM notification_destinations WHERE tenant_id = ? AND kind = 'email' AND state = 'active' AND email_address IS NOT NULL",
          [tenantId],
        );
        const excluded = new Set(active.map((row) => row.email_address.toLowerCase()));
        return recipients.filter((recipient) => !excluded.has(recipient.email.toLowerCase()));
      },
    });
    return {
      notify: (handoff: { tenantId: string; inquiryId: string; skipNotificationDestinationEmails?: boolean }) =>
        notifier.notify({
          ...handoff,
          skipNotificationDestinationEmails:
            handoff.skipNotificationDestinationEmails ?? input.skipNotificationDestinationEmails,
        }),
    };
  })();
