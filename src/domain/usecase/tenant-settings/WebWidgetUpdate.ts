import type { WebWidget } from '../../entity/web-widget/WebWidget';
import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { OrganizationRepository } from '../adapter-interface/repository/OrganizationRepository';
import type { TenantRepository } from '../adapter-interface/repository/TenantRepository';
import type { WebWidgetRepository } from '../adapter-interface/repository/WebWidgetRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';
import { tenantOrganizationCheck } from './TenantOrganizationCheck';
import { webWidgetDefault } from './TenantSettingsDefaults';

export const webWidgetUpdate =
  (deps: {
    readonly webWidgetRepository: WebWidgetRepository;
    readonly tenantRepository: Pick<TenantRepository, 'findById'>;
    readonly organizationRepository: Pick<OrganizationRepository, 'listByTenant'>;
    readonly auditLogRepository: Pick<AuditLogRepository, 'append'>;
    readonly runtime: RuntimePort;
  }) =>
  async (
    actor: AuthenticatedActor,
    tenantId: string,
    input: Pick<WebWidget, 'allowedOrigins' | 'acceptingState'> & { readonly organizationId?: string | null },
  ): Promise<Result<WebWidget>> => {
    const stored = await deps.webWidgetRepository.findByTenant(tenantId);
    let current: WebWidget;
    if (stored !== null) {
      current = stored;
    } else {
      const tenant = await deps.tenantRepository.findById(tenantId);
      if (tenant === null) {
        return failure({ code: 'not_found' });
      }
      current = { ...webWidgetDefault(tenantId), id: deps.runtime.newId(), siteCode: deps.runtime.newId() };
    }
    const organization =
      input.organizationId === undefined
        ? success(current.organizationId)
        : await tenantOrganizationCheck(deps.organizationRepository, tenantId, input.organizationId);
    if (!organization.ok) {
      return failure(organization.error);
    }
    const updated: WebWidget = {
      ...current,
      organizationId: organization.value,
      allowedOrigins: input.allowedOrigins,
      acceptingState: input.acceptingState,
    };
    await deps.webWidgetRepository.save(updated);
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId,
      actorUserId: actor.userId,
      action: 'web_widget.update',
      targetType: 'web_widget',
      targetId: current.id,
      result: 'success',
    });
    return success(updated);
  };
