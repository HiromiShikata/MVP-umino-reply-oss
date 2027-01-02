export interface InquiryHandoffNotifier {
  notify(handoff: { tenantId: string; inquiryId: string; skipNotificationDestinationEmails?: boolean }): Promise<void>;
}
