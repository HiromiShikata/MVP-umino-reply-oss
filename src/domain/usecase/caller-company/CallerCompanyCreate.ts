import type { CallerCompany } from '../../entity/caller-company/CallerCompany';
import { toE164PhoneNumber } from '../../entity/caller-company/PhoneNumberE164';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { CallerCompanyRepository } from '../adapter-interface/repository/CallerCompanyRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';
export const callerCompanyCreate =
  (deps: {
    callerCompanyRepository: CallerCompanyRepository;
    industryRepository?: { findById(tenantId: string, id: string): Promise<unknown> };
    auditLogRepository: AuditLogRepository;
    runtime: RuntimePort;
  }) =>
  async (
    input: Omit<CallerCompany, 'id' | 'updatedAt'>,
    actorUserId: string | null = null,
  ): Promise<Result<CallerCompany>> => {
    if (
      input.industryId &&
      deps.industryRepository &&
      !(await deps.industryRepository.findById(input.tenantId, input.industryId))
    )
      return failure({ code: 'invalid_input', message: '入力を確かめてください。' });
    const phoneNumbers = input.phoneNumbers.map(toE164PhoneNumber);
    if (phoneNumbers.some((phone) => phone === null))
      return failure({ code: 'invalid_input', message: '入力を確かめてください。' });
    if (new Set(phoneNumbers).size !== phoneNumbers.length)
      return failure({ code: 'conflict', message: '同じ電話番号が既にあります。' });
    for (const phone of phoneNumbers as string[]) {
      const owner = await deps.callerCompanyRepository.findByPhoneNumber(input.tenantId, phone);
      if (owner !== null) return failure({ code: 'conflict', message: '同じ電話番号が既にあります。' });
    }
    if (await deps.callerCompanyRepository.findByName(input.tenantId, input.name))
      return failure({ code: 'conflict', message: '同じ会社名があります。' });
    const company = {
      ...input,
      phoneNumbers: phoneNumbers as string[],
      id: deps.runtime.newId(),
      updatedAt: deps.runtime.nowIso(),
    };
    await deps.callerCompanyRepository.save(company);
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId: company.tenantId,
      actorUserId,
      action: 'callerCompany.create',
      targetType: 'caller_company',
      targetId: company.id,
      result: 'success',
    });
    return success(company);
  };
