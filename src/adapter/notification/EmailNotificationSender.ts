import type { MailPort } from '../../domain/usecase/adapter-interface/MailPort';
export const emailNotificationSender = (mail: MailPort) => ({
  send: (input: { to: string; subject: string; text: string }) =>
    mail.send({ kind: 'callNotification', to: input.to, subject: input.subject, body: input.text }),
});
