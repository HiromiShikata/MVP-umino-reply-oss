import type { PhoneNumberAssignment, PhoneNumberPoolEntry } from '../../../entity/phone-number-pool/PhoneNumberPool';

export interface PhoneNumberPoolRow {
  readonly entry: PhoneNumberPoolEntry;
  readonly assignedTenantId: string | null;
  readonly cooldownUntil: string | null;
}

export type ClaimResult = 'claimed' | 'number_taken' | 'tenant_already_assigned';

export interface PhoneNumberPoolRepository {
  findPoolNumber(phoneNumber: string): Promise<PhoneNumberPoolEntry | null>;
  registerPoolNumber(entry: PhoneNumberPoolEntry, registeredAtIso: string): Promise<void>;
  listPool(): Promise<PhoneNumberPoolRow[]>;
  findVacantCandidates(nowIso: string, limit: number): Promise<PhoneNumberPoolEntry[]>;
  countVacancies(nowIso: string): Promise<number>;
  findActiveAssignment(tenantId: string): Promise<PhoneNumberAssignment | null>;
  claimNumber(assignment: PhoneNumberAssignment, businessHoursJson: string): Promise<ClaimResult>;
  releaseAssignment(
    tenantId: string,
    releasedAtIso: string,
    cooldownUntilIso: string,
  ): Promise<PhoneNumberAssignment | null>;
}
