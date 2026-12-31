export type InquiryServiceState = 'released' | 'unreleased';

export const inquiryServiceStateOf = (value: string | null): InquiryServiceState =>
  value === 'released' ? 'released' : 'unreleased';
