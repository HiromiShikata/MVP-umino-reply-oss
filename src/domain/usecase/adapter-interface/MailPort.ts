export type MailKind = 'visitorReply' | 'staffHandoffNotice' | 'invitation' | 'callNotification';

export interface MailMessage {
  readonly kind: MailKind;
  readonly to: string;
  readonly subject: string;
  readonly body: string;
}

export interface MailPort {
  send(message: MailMessage): Promise<void>;
}
