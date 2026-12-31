export type InquiryMessageSender = 'visitor' | 'ai' | 'staff';

export interface InquiryMessage {
  readonly id: string;
  readonly inquiryId: string;
  readonly sender: InquiryMessageSender;
  readonly body: string;
  readonly createdAt: string;
}
