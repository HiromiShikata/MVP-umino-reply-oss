import type { PhoneLine } from '../../../entity/phone-line/PhoneLine';

export type PhoneNumberRemoval = 'removed' | 'already_removed' | 'not_found';

export interface PhoneNumberRepository {
  findByPhoneNumber(phoneNumber: string): Promise<PhoneLine | null>;
  registerPhoneNumber(tenantId: string, phoneNumber: string, id: string): Promise<PhoneLine>;
  removePhoneNumber(tenantId: string, id: string): Promise<PhoneNumberRemoval>;
}
