import type { TenantSettings } from '../../entity/tenant-settings/TenantSettings';
import { japanCalendarMonth } from '../../policy/JapanCalendarMonth';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { TenantSettingsRepository } from '../adapter-interface/repository/TenantSettingsRepository';
import { failure, type Result, success } from '../Result';

export interface TenantSettingsView {
  readonly settings: TenantSettings;
  readonly aiMonthlyUsageYen: number;
}

export const tenantSettingsRead =
  (deps: { readonly tenantSettingsRepository: TenantSettingsRepository; readonly runtime: RuntimePort }) =>
  async (tenantId: string): Promise<Result<TenantSettingsView>> => {
    const settings = await deps.tenantSettingsRepository.findByTenant(tenantId);
    if (settings === null) {
      return failure({ code: 'not_found' });
    }
    const range = japanCalendarMonth(deps.runtime.nowIso());
    const microYen = await deps.tenantSettingsRepository.sumAiCostMicroYen(tenantId, range.fromIso, range.toIso);
    return success({ settings, aiMonthlyUsageYen: Math.ceil(microYen / 1_000_000) });
  };
