export interface PhoneLine {
  readonly id: string;
  readonly tenantId: string;
  readonly organizationId: string | null;
  readonly phoneNumber: string | null;
  readonly businessHoursJson: string;
  readonly outOfHoursGuidance: string;
  readonly handoffDestination: string | null;
  readonly greetingText: string;
  readonly recordingConsentText: string;
  readonly transcriptConsentText: string;
}
