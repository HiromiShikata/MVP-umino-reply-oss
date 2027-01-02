export type WidgetMessageSender = 'visitor' | 'ai' | 'staff';

export interface WidgetMessage {
  readonly id: string;
  readonly sender: WidgetMessageSender;
  readonly body: string;
  readonly citedKnowledgeTitles: readonly string[];
}

export interface WidgetContact {
  readonly name: string;
  readonly contact: string;
}

export type WidgetHandoffState = 'idle' | 'sending' | 'sent' | 'failed';

export const HANDOFF_SENTENCE =
  'こちらではお答えできないため、担当者からご連絡します。メールアドレスか電話番号をお聞かせください。';
