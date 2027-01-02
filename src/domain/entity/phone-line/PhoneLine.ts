import type { PhoneReceptionMode, PhoneRecordingMode } from './PhoneLineModes';

export interface PhoneLine {
  readonly id: string;
  readonly tenantId: string;
  readonly organizationId: string | null;
  readonly phoneNumber: string | null;
  readonly businessHoursJson: string;
  readonly outOfHoursGuidance: string;
  readonly handoffDestination: string | null;
  readonly greetingText: string;
  readonly receptionMode: PhoneReceptionMode;
  readonly recordingMode: PhoneRecordingMode;
}
