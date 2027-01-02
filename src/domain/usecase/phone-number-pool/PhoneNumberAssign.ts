import type {
  PhoneNumberAssignment,
  PhoneNumberAssignmentConsent,
} from '../../entity/phone-number-pool/PhoneNumberPool';
import { hasConsent, PHONE_NUMBER_VACANCY_WARNING_THRESHOLD } from '../../entity/phone-number-pool/PhoneNumberPool';
import type { PhoneNumberVacancyNotifier } from '../adapter-interface/PhoneNumberVacancyNotifier';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { PhoneNumberPoolRepository } from '../adapter-interface/repository/PhoneNumberPoolRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';
import { DEFAULT_PHONE_BUSINESS_HOURS_JSON } from '../tenant-settings/TenantSettingsDefaults';

export const CLAIM_ATTEMPTS = 5;
export const CANDIDATES_PER_ATTEMPT = 10;

export type PhoneNumberAssignOutcome =
  | { readonly status: 'assigned'; readonly assignment: PhoneNumberAssignment }
  | { readonly status: 'already_assigned'; readonly assignment: PhoneNumberAssignment }
  | { readonly status: 'no_vacancy' };

export interface PhoneNumberAssignInput {
  readonly tenantId: string;
  readonly consent: PhoneNumberAssignmentConsent | null;
}

export const phoneNumberAssign =
  (deps: {
    readonly phoneNumberPoolRepository: PhoneNumberPoolRepository;
    readonly auditLogRepository: Pick<AuditLogRepository, 'append'>;
    readonly runtime: RuntimePort;
    readonly vacancyNotifier: PhoneNumberVacancyNotifier;
  }) =>
  async (input: PhoneNumberAssignInput): Promise<Result<PhoneNumberAssignOutcome>> => {
    if (!hasConsent(input.consent)) {
      return failure({ code: 'invalid_input', message: '転送先としてだけ使うことへの同意がないため割り当てません。' });
    }
    const consent = input.consent;
    const active = await deps.phoneNumberPoolRepository.findActiveAssignment(input.tenantId);
    if (active !== null) return success({ status: 'already_assigned', assignment: active });

    const before = await deps.phoneNumberPoolRepository.countVacancies(deps.runtime.nowIso());
    if (before === 0) {
      await deps.vacancyNotifier.notifyNoVacancy();
      return success({ status: 'no_vacancy' });
    }

    for (let attempt = 0; attempt < CLAIM_ATTEMPTS; attempt++) {
      const nowIso = deps.runtime.nowIso();
      const candidates = await deps.phoneNumberPoolRepository.findVacantCandidates(nowIso, CANDIDATES_PER_ATTEMPT);
      for (const candidate of candidates) {
        const assignment: PhoneNumberAssignment = {
          id: deps.runtime.newId(),
          tenantId: input.tenantId,
          phoneNumber: candidate.phoneNumber,
          phoneLineId: deps.runtime.newId(),
          consent,
          assignedAt: nowIso,
          releasedAt: null,
          cooldownUntil: null,
        };
        const claimed = await deps.phoneNumberPoolRepository.claimNumber(assignment, DEFAULT_PHONE_BUSINESS_HOURS_JSON);
        if (claimed === 'number_taken') continue;
        if (claimed === 'tenant_already_assigned') {
          const existing = await deps.phoneNumberPoolRepository.findActiveAssignment(input.tenantId);
          if (existing !== null) return success({ status: 'already_assigned', assignment: existing });
          continue;
        }
        await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
          tenantId: input.tenantId,
          actorUserId: consent.consentUserId,
          action: 'phone_number.assign',
          targetType: 'phone_number_assignment',
          targetId: assignment.id,
          result: 'success',
        });
        const remaining = before - 1;
        if (before > PHONE_NUMBER_VACANCY_WARNING_THRESHOLD && remaining <= PHONE_NUMBER_VACANCY_WARNING_THRESHOLD) {
          await deps.vacancyNotifier.notifyLowVacancy(remaining);
        }
        return success({ status: 'assigned', assignment });
      }
    }
    await deps.vacancyNotifier.notifyNoVacancy();
    return success({ status: 'no_vacancy' });
  };
