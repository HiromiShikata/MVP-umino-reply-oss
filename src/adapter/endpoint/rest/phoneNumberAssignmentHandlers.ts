import type { TenantPhoneNumberAssignmentResponse } from '../../../contract/v1/dto';
import { d1PhoneNumberPoolRepository } from '../../repository/d1/D1PhoneNumberPoolRepository';
import { apiError } from './errorResponse';
import type { HandlerDependencies, HandlerMap } from './handlerSupport';

export const phoneNumberAssignmentHandlers = ({ sql, phoneNumberPoolEnabled }: HandlerDependencies): HandlerMap => {
  const phoneNumberPoolRepository = d1PhoneNumberPoolRepository(sql);
  return {
    'settings.phoneNumberAssignment.read': async (c) => {
      if (phoneNumberPoolEnabled !== true) return apiError(c, 'not_found');
      if (c.get('session') === null) return apiError(c, 'unauthenticated');
      const assignment = await phoneNumberPoolRepository.findActiveAssignment(c.req.param('tenantId') ?? '');
      const response: TenantPhoneNumberAssignmentResponse = {
        assignment:
          assignment === null ? null : { phoneNumber: assignment.phoneNumber, assignedAt: assignment.assignedAt },
      };
      return c.json(response, 200);
    },
  };
};
