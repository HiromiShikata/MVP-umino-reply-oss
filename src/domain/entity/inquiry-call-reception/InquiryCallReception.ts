export interface InquiryCallReception {
  readonly inquiryCallId: string;
  readonly tenantId: string;
  readonly purpose: string | null;
  readonly companyName: string | null;
  readonly personName: string | null;
  readonly callbackPhoneNumber: string | null;
  readonly capturedAt: string;
}
