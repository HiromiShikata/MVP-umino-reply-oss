import type { PhoneLine } from '../../entity/phone-line/PhoneLine';
import type { PhoneLineRepository } from '../adapter-interface/repository/PhoneLineRepository';
import type { TenantRepository } from '../adapter-interface/repository/TenantRepository';
import { failure, type Result, success } from '../Result';
import { phoneLineDefault } from './TenantSettingsDefaults';

export type PhoneLineSettingsView = PhoneLine & { readonly phoneNumbers: readonly string[] };

export const phoneLineRead =
  (deps: {
    readonly phoneLineRepository: PhoneLineRepository;
    readonly tenantRepository: Pick<TenantRepository, 'findById'>;
  }) =>
  async (tenantId: string): Promise<Result<PhoneLineSettingsView>> => {
    const line = await deps.phoneLineRepository.findByTenant(tenantId);
    if (line !== null) {
      const lines = await deps.phoneLineRepository.listByTenant(tenantId);
      return success({
        ...line,
        phoneNumbers: lines.flatMap((candidate) => (candidate.phoneNumber ? [candidate.phoneNumber] : [])),
      });
    }
    const tenant = await deps.tenantRepository.findById(tenantId);
    if (tenant === null) return failure({ code: 'not_found' });
    return success({ ...phoneLineDefault(tenantId), phoneNumbers: [] });
  };
