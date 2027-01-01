import type { BotProfile } from '../../../entity/bot-profile/BotProfile';

export interface BotProfileRepository {
  findByTenantId(tenantId: string): Promise<BotProfile | null>;
  findByTenant(tenantId: string): Promise<BotProfile | null>;
  save(profile: BotProfile): Promise<void>;
}
