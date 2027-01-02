export const PHONE_NUMBER_COOLDOWN_DAYS = 90;
export const PHONE_NUMBER_VACANCY_WARNING_THRESHOLD = 3;

export interface PhoneNumberPoolEntry {
  readonly id: string;
  readonly phoneNumber: string;
  readonly providerNumberId: string;
  readonly assignableFrom: string;
}

export interface PhoneNumberAssignmentConsent {
  readonly consentUserId: string;
  readonly consentedAt: string;
  readonly consentTextVersion: string;
}

export interface PhoneNumberAssignment {
  readonly id: string;
  readonly tenantId: string;
  readonly phoneNumber: string;
  readonly phoneLineId: string;
  readonly consent: PhoneNumberAssignmentConsent;
  readonly assignedAt: string;
  readonly releasedAt: string | null;
  readonly cooldownUntil: string | null;
}

export const cooldownUntilOf = (releasedAtIso: string): string =>
  new Date(Date.parse(releasedAtIso) + PHONE_NUMBER_COOLDOWN_DAYS * 24 * 60 * 60 * 1000).toISOString();

export const hasConsent = (
  consent: PhoneNumberAssignmentConsent | null | undefined,
): consent is PhoneNumberAssignmentConsent =>
  consent !== null &&
  consent !== undefined &&
  consent.consentUserId.trim() !== '' &&
  consent.consentTextVersion.trim() !== '' &&
  !Number.isNaN(Date.parse(consent.consentedAt));
