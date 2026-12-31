import type { BotProfile } from '../../entity/bot-profile/BotProfile';
import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { BotProfileRepository } from '../adapter-interface/repository/BotProfileRepository';
import type { TenantRepository } from '../adapter-interface/repository/TenantRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';
import { botProfileDefault } from './TenantSettingsDefaults';

export type BotProfileUpdateInput = Omit<BotProfile, 'tenantId'>;

export const botProfileUpdate =
  (deps: {
    readonly botProfileRepository: BotProfileRepository;
    readonly tenantRepository: Pick<TenantRepository, 'findById'>;
    readonly auditLogRepository: Pick<AuditLogRepository, 'append'>;
    readonly runtime: RuntimePort;
  }) =>
  async (actor: AuthenticatedActor, tenantId: string, input: BotProfileUpdateInput): Promise<Result<BotProfile>> => {
    const stored = await deps.botProfileRepository.findByTenant(tenantId);
    let current: BotProfile;
    if (stored !== null) {
      current = stored;
    } else {
      const tenant = await deps.tenantRepository.findById(tenantId);
      if (tenant === null) {
        return failure({ code: 'not_found' });
      }
      current = botProfileDefault(tenant);
    }
    const updated: BotProfile = { ...current, ...input, tenantId };
    await deps.botProfileRepository.save(updated);
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId,
      actorUserId: actor.userId,
      action: 'bot_profile.update',
      targetType: 'bot_profile',
      targetId: tenantId,
      result: 'success',
    });
    return success(updated);
  };
