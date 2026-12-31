export interface InquiryCall {
  readonly id: string;
  readonly inquiryId: string;
  readonly startedAt: string;
  readonly endedAt: string | null;
  readonly recordingConsent: boolean;
  readonly transcriptConsent: boolean;
  readonly recordingStorageKey: string | null;
}
