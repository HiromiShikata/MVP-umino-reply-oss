import type { MailPort } from '../../domain/usecase/adapter-interface/MailPort';
import type { RuntimePort } from '../../domain/usecase/adapter-interface/RuntimePort';
import type { SqlClient } from '../repository/SqlClient';
import { d1OutboxMailPort } from './D1OutboxMailPort';
import { enqueueOperatorErrorMail, OPERATOR_ERROR_MAIL_KIND } from './OperatorErrorMail';

export interface EmailSendBinding {
  send(message: { from: string; to: string; subject: string; text: string }): Promise<unknown>;
}

type MailInput = {
  readonly email: EmailSendBinding;
  readonly from: string;
  readonly sql: SqlClient;
  readonly runtime: RuntimePort;
  readonly operatorErrorTo?: string;
  readonly productName?: string;
};

export const cloudflareEmailMailPort = (input: MailInput): MailPort => {
  const outbox = d1OutboxMailPort(input);
  return {
    async send(mail) {
      if (mail.kind !== 'invitation') return outbox.send(mail);
      await input.email.send({ from: input.from, to: mail.to, subject: mail.subject, text: mail.body });
    },
  };
};

type QueuedMail = { id: string; to_address: string; subject: string; body: string; kind: string; created_at: string };

export const deliverQueuedMail = async (input: MailInput): Promise<void> => {
  const rows = await input.sql.all<QueuedMail>(
    "SELECT id, to_address, subject, body, kind, created_at FROM mail_outbox WHERE body <> ''",
  );
  const cutoff = Date.parse(input.runtime.nowIso()) - 24 * 60 * 60 * 1000;
  const failures: unknown[] = [];
  for (const row of rows) {
    if (Date.parse(row.created_at) < cutoff) {
      if (row.kind !== OPERATOR_ERROR_MAIL_KIND) {
        try {
          await enqueueOperatorErrorMail({
            to: input.operatorErrorTo,
            productName: input.productName,
            sql: input.sql,
            runtime: input.runtime,
            kind: 'mail delivery gave up',
            error: new Error(`mail ${row.kind} was not delivered within 24 hours`),
          });
        } catch (error) {
          failures.push(error);
          continue;
        }
      }
      await input.sql.run("UPDATE mail_outbox SET body = '' WHERE id = ?", [row.id]);
      console.error('mail delivery gave up', row.id, row.kind);
      continue;
    }
    try {
      await input.email.send({ from: input.from, to: row.to_address, subject: row.subject, text: row.body });
      await input.sql.run("UPDATE mail_outbox SET body = '' WHERE id = ?", [row.id]);
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length > 0) throw new AggregateError(failures, 'queued mail delivery failed');
};
