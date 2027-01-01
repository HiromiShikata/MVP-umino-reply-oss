import { getCookie } from 'hono/cookie';
import type { AccountPasswordChangeRequest, AccountReadResponse } from '../../../contract/v1/dto';
import { accountPasswordChangeSchema, accountUpdateSchema } from '../../../contract/v1/schemas';
import { accountPasswordChange } from '../../../domain/usecase/account/AccountPasswordChange';
import { accountUpdate } from '../../../domain/usecase/account/AccountUpdate';
import { d1AuditLogRepository } from '../../repository/d1/D1AuditLogRepository';
import { d1SessionRepository } from '../../repository/d1/D1SessionRepository';
import { d1UserRepository } from '../../repository/d1/D1UserRepository';
import { SESSION_COOKIE_NAME } from './authorization';
import { apiError, respondUseCaseError } from './errorResponse';
import { type HandlerDependencies, type HandlerMap, parseJson } from './handlerSupport';
import { sessionUserView } from './sessionUserView';

export const accountHandlers = ({ sql, runtime, passwordHasher }: HandlerDependencies): HandlerMap => {
  const userRepository = d1UserRepository(sql);
  const auditLogRepository = d1AuditLogRepository(sql);
  const sessionRepository = d1SessionRepository(sql);
  const view = sessionUserView(sql);

  return {
    'account.read': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const response: AccountReadResponse = { user: await view(session) };
      return c.json(response, 200);
    },
    'account.update': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const body = await parseJson(c, accountUpdateSchema);
      if (!body.ok) {
        return body.response;
      }
      const result = await accountUpdate({ userRepository, auditLogRepository, runtime })(
        session.user.id,
        session.user.tenantId,
        body.value.displayName,
        body.value.email,
      );
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      const response: AccountReadResponse = {
        user: await view({ ...session, user: { ...session.user, ...result.value } }),
      };
      return c.json(response, 200);
    },
    'account.password.change': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const body = await parseJson(c, accountPasswordChangeSchema);
      if (!body.ok) {
        return body.response;
      }
      const input: AccountPasswordChangeRequest = body.value;
      const keptSessionTokenHash = await runtime.hashSecret(getCookie(c, SESSION_COOKIE_NAME) ?? '');
      const result = await accountPasswordChange({
        userRepository,
        sessionRepository,
        passwordHasher,
        auditLogRepository,
        runtime,
      })(
        session.user.id,
        session.user.tenantId,
        session.user.email,
        keptSessionTokenHash,
        input.currentPassword,
        input.newPassword,
      );
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      return c.body(null, 204);
    },
  };
};
