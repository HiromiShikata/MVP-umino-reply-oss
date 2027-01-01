import type { PhoneLine } from '../../../entity/phone-line/PhoneLine';

export interface PhoneLineRepository {
  findByTenant(tenantId: string): Promise<PhoneLine | null>;
  listByTenant(tenantId: string): Promise<readonly PhoneLine[]>;
  updateBusinessHoursByTenant(tenantId: string, businessHoursJson: string): Promise<void>;
  save(line: PhoneLine): Promise<void>;
}
