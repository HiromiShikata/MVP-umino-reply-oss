import type { MailPort } from '../../domain/usecase/adapter-interface/MailPort';
import type { RuntimePort } from '../../domain/usecase/adapter-interface/RuntimePort';
import type { SqlClient } from '../repository/SqlClient';

export const d1OutboxMailPort = (input: { readonly sql: SqlClient; readonly runtime: RuntimePort }): MailPort => ({
  async send(mail) {
    await input.sql.run(
      'INSERT INTO mail_outbox (id, to_address, subject, body, kind, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [input.runtime.newId(), mail.to, mail.subject, mail.body, mail.kind, input.runtime.nowIso()],
    );
  },
});
