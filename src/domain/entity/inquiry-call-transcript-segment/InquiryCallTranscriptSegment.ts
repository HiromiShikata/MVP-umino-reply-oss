export interface InquiryCallTranscriptSegment {
  readonly id: string;
  readonly inquiryCallId: string;
  readonly startOffsetMs: number;
  readonly text: string;
}
