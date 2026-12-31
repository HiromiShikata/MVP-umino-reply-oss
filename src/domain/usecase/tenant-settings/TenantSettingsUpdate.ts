import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { TenantSettingsRepository } from '../adapter-interface/repository/TenantSettingsRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result } from '../Result';
import { type TenantSettingsView, tenantSettingsRead } from './TenantSettingsRead';

export interface TenantSettingsUpdateInput {
  readonly companyName: string;
  readonly contactEmail?: string | null;
  readonly recordingRetentionDays: number;
  readonly transcriptRetentionDays: number;
}

export const tenantSettingsUpdate =
  (deps: {
    readonly tenantSettingsRepository: TenantSettingsRepository;
    readonly auditLogRepository: Pick<AuditLogRepository, 'append'>;
    readonly runtime: RuntimePort;
  }) =>
  async (
    actor: AuthenticatedActor,
    tenantId: string,
    input: TenantSettingsUpdateInput,
  ): Promise<Result<TenantSettingsView>> => {
    const current = await deps.tenantSettingsRepository.findByTenant(tenantId);
    if (current === null) {
      return failure({ code: 'not_found' });
    }
    await deps.tenantSettingsRepository.save({
      ...current,
      companyName: input.companyName,
      contactEmail: input.contactEmail === undefined ? current.contactEmail : input.contactEmail,
      recordingRetentionDays: input.recordingRetentionDays,
      transcriptRetentionDays: input.transcriptRetentionDays,
    });
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId,
      actorUserId: actor.userId,
      action: 'tenant_settings.update',
      targetType: 'tenant',
      targetId: tenantId,
      result: 'success',
    });
    const view = await tenantSettingsRead(deps)(tenantId);
    return view;
  };
