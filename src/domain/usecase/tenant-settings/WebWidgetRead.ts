import type { WebWidget } from '../../entity/web-widget/WebWidget';
import type { TenantRepository } from '../adapter-interface/repository/TenantRepository';
import type { WebWidgetRepository } from '../adapter-interface/repository/WebWidgetRepository';
import { failure, type Result, success } from '../Result';
import { webWidgetDefault } from './TenantSettingsDefaults';

export const webWidgetRead =
  (deps: {
    readonly webWidgetRepository: WebWidgetRepository;
    readonly tenantRepository: Pick<TenantRepository, 'findById'>;
  }) =>
  async (tenantId: string): Promise<Result<WebWidget>> => {
    const widget = await deps.webWidgetRepository.findByTenant(tenantId);
    if (widget !== null) {
      return success(widget);
    }
    const tenant = await deps.tenantRepository.findById(tenantId);
    return tenant === null ? failure({ code: 'not_found' }) : success(webWidgetDefault(tenantId));
  };
