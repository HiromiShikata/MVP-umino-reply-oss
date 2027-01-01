export type InquiryHandoffStatus = 'waiting' | 'accepted' | 'done';

export interface InquiryHandoff {
  readonly id: string;
  readonly inquiryId: string;
  readonly reason: string;
  readonly contactName: string | null;
  readonly contactEmail: string | null;
  readonly contactPhone: string | null;
  readonly status: InquiryHandoffStatus;
}
