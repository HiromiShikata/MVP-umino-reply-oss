import type { PhoneLine } from '../../entity/phone-line/PhoneLine';
import type { PhoneReceptionMode, PhoneRecordingMode } from '../../entity/phone-line/PhoneLineModes';
import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { OrganizationRepository } from '../adapter-interface/repository/OrganizationRepository';
import type { PhoneLineRepository } from '../adapter-interface/repository/PhoneLineRepository';
import type { TenantRepository } from '../adapter-interface/repository/TenantRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';
import type { PhoneLineSettingsView } from './PhoneLineRead';
import { tenantOrganizationCheck } from './TenantOrganizationCheck';
import { phoneLineDefault } from './TenantSettingsDefaults';

export type PhoneLineUpdateInput = Omit<
  PhoneLine,
  'id' | 'tenantId' | 'phoneNumber' | 'organizationId' | 'receptionMode' | 'recordingMode'
> & {
  readonly organizationId?: string | null;
  readonly receptionMode?: PhoneReceptionMode;
  readonly recordingMode?: PhoneRecordingMode;
};

export const phoneLineUpdate =
  (deps: {
    readonly phoneLineRepository: PhoneLineRepository;
    readonly tenantRepository: Pick<TenantRepository, 'findById'>;
    readonly organizationRepository: Pick<OrganizationRepository, 'listByTenant'>;
    readonly auditLogRepository: Pick<AuditLogRepository, 'append'>;
    readonly runtime: RuntimePort;
  }) =>
  async (
    actor: AuthenticatedActor,
    tenantId: string,
    input: PhoneLineUpdateInput,
  ): Promise<Result<PhoneLineSettingsView>> => {
    const stored = await deps.phoneLineRepository.findByTenant(tenantId);
    let current: PhoneLine;
    if (stored !== null) {
      current = stored;
    } else {
      const tenant = await deps.tenantRepository.findById(tenantId);
      if (tenant === null) {
        return failure({ code: 'not_found' });
      }
      current = { ...phoneLineDefault(tenantId), id: deps.runtime.newId() };
    }
    const organization =
      input.organizationId === undefined
        ? success(current.organizationId)
        : await tenantOrganizationCheck(deps.organizationRepository, tenantId, input.organizationId);
    if (!organization.ok) {
      return failure(organization.error);
    }
    const { organizationId: _requested, receptionMode, recordingMode, ...settings } = input;
    const changes = {
      ...settings,
      organizationId: organization.value,
      receptionMode: receptionMode ?? current.receptionMode,
      recordingMode: recordingMode ?? current.recordingMode,
    };
    const updated: PhoneLine = { ...current, ...changes };
    const storedLines = await deps.phoneLineRepository.listByTenant(tenantId);
    const linesToUpdate = storedLines.length > 0 ? storedLines : [current];
    await Promise.all(linesToUpdate.map((line) => deps.phoneLineRepository.save({ ...line, ...changes })));
    await deps.phoneLineRepository.updateBusinessHoursByTenant(tenantId, input.businessHoursJson);
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId,
      actorUserId: actor.userId,
      action: 'phone_line.update',
      targetType: 'phone_line',
      targetId: current.id,
      result: 'success',
    });
    const lines = await deps.phoneLineRepository.listByTenant(tenantId);
    return success({
      ...updated,
      phoneNumbers: lines.flatMap((candidate) => (candidate.phoneNumber ? [candidate.phoneNumber] : [])),
    });
  };
