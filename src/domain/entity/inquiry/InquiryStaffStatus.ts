export type InquiryStaffStatus = 'todo' | 'handoff' | 'done' | 'answered';

export const deriveInquiryStaffStatus = (input: {
  readonly inquiryStatus: string;
  readonly handoffStatus: string | null;
}): InquiryStaffStatus => {
  if (input.handoffStatus === 'waiting') return 'todo';
  if (input.handoffStatus === 'accepted') return 'handoff';
  if (input.handoffStatus === 'done') return 'done';
  if (input.inquiryStatus === 'answered') return 'answered';
  if (input.inquiryStatus === 'closed') return 'done';
  if (input.inquiryStatus === 'handoff') return 'todo';
  return 'todo';
};
