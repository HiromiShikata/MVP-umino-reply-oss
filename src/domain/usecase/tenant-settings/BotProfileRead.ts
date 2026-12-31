import type { BotProfile } from '../../entity/bot-profile/BotProfile';
import type { BotProfileRepository } from '../adapter-interface/repository/BotProfileRepository';
import type { TenantRepository } from '../adapter-interface/repository/TenantRepository';
import { failure, type Result, success } from '../Result';
import { botProfileDefault } from './TenantSettingsDefaults';

export const botProfileRead =
  (deps: {
    readonly botProfileRepository: BotProfileRepository;
    readonly tenantRepository: Pick<TenantRepository, 'findById'>;
  }) =>
  async (tenantId: string): Promise<Result<BotProfile>> => {
    const profile = await deps.botProfileRepository.findByTenant(tenantId);
    if (profile !== null) {
      return success(profile);
    }
    const tenant = await deps.tenantRepository.findById(tenantId);
    return tenant === null ? failure({ code: 'not_found' }) : success(botProfileDefault(tenant));
  };
