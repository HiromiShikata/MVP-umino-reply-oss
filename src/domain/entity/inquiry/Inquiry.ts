export type InquiryChannel = 'web' | 'phone';
export type InquiryStatus = 'open' | 'answered' | 'handoff' | 'closed';

export interface Inquiry {
  readonly id: string;
  readonly tenantId: string;
  readonly organizationId: string | null;
  readonly channel: InquiryChannel;
  readonly webWidgetId: string | null;
  readonly phoneLineId: string | null;
  readonly status: InquiryStatus;
  readonly createdAt: string;
}
