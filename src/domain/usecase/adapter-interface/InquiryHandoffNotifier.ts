export interface InquiryHandoffNotifier {
  notify(handoff: { tenantId: string; inquiryId: string }): Promise<void>;
}
