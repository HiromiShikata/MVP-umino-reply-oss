export interface CallEndedNotifier {
  notify(input: { readonly tenantId: string; readonly inquiryId: string }): Promise<void>;
}
