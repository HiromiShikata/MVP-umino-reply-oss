import type { TenantSettings } from '../../../entity/tenant-settings/TenantSettings';

export interface TenantSettingsRepository {
  findByTenant(tenantId: string): Promise<TenantSettings | null>;
  save(settings: TenantSettings): Promise<void>;
  sumAiCostMicroYen(tenantId: string, fromIso: string, toIso: string): Promise<number>;
}
