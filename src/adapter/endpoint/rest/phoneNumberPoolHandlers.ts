import type {
  PhoneNumberPoolEntryDto,
  PhoneNumberPoolEntryResponse,
  PhoneNumberPoolListResponse,
} from '../../../contract/v1/dto';
import { phoneNumberPoolRegisterSchema } from '../../../contract/v1/schemas';
import type { PhoneNumberPoolRow } from '../../../domain/usecase/adapter-interface/repository/PhoneNumberPoolRepository';
import { phoneNumberPoolList } from '../../../domain/usecase/phone-number-pool/PhoneNumberPoolList';
import { phoneNumberPoolRegister } from '../../../domain/usecase/phone-number-pool/PhoneNumberPoolRegister';
import { d1AuditLogRepository } from '../../repository/d1/D1AuditLogRepository';
import { d1PhoneNumberPoolRepository } from '../../repository/d1/D1PhoneNumberPoolRepository';
import { apiError, respondUseCaseError } from './errorResponse';
import { type HandlerDependencies, type HandlerMap, parseJson } from './handlerSupport';

const toDto = (row: PhoneNumberPoolRow): PhoneNumberPoolEntryDto => ({
  id: row.entry.id,
  phoneNumber: row.entry.phoneNumber,
  providerNumberId: row.entry.providerNumberId,
  assignableFrom: row.entry.assignableFrom,
  assignedTenantId: row.assignedTenantId,
  cooldownUntil: row.cooldownUntil,
});

export const phoneNumberPoolHandlers = ({ sql, runtime, phoneNumberPoolEnabled }: HandlerDependencies): HandlerMap => {
  const phoneNumberPoolRepository = d1PhoneNumberPoolRepository(sql);
  const auditLogRepository = d1AuditLogRepository(sql);
  return {
    'admin.phoneNumberPool.list': async (c) => {
      if (phoneNumberPoolEnabled !== true) return apiError(c, 'not_found');
      const session = c.get('session');
      if (session === null) return apiError(c, 'unauthenticated');
      const result = await phoneNumberPoolList({ phoneNumberPoolRepository })(session.actor);
      if (!result.ok) return respondUseCaseError(c, result.error);
      const response: PhoneNumberPoolListResponse = { phoneNumbers: result.value.map(toDto) };
      return c.json(response, 200);
    },
    'admin.phoneNumberPool.register': async (c) => {
      if (phoneNumberPoolEnabled !== true) return apiError(c, 'not_found');
      const session = c.get('session');
      if (session === null) return apiError(c, 'unauthenticated');
      const body = await parseJson(c, phoneNumberPoolRegisterSchema);
      if (!body.ok) return body.response;
      const result = await phoneNumberPoolRegister({ phoneNumberPoolRepository, auditLogRepository, runtime })(
        session.actor,
        body.value,
      );
      if (!result.ok) return respondUseCaseError(c, result.error);
      const response: PhoneNumberPoolEntryResponse = {
        phoneNumber: {
          id: result.value.id,
          phoneNumber: result.value.phoneNumber,
          providerNumberId: result.value.providerNumberId,
          assignableFrom: result.value.assignableFrom,
          assignedTenantId: null,
          cooldownUntil: null,
        },
      };
      return c.json(response, 201);
    },
  };
};
