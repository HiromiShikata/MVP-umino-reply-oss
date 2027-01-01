import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { SessionCreateResponse, SessionReadResponse } from '../../../contract/v1/dto';
import { sessionCreateSchema } from '../../../contract/v1/schemas';
import { sessionCreate } from '../../../domain/usecase/session/SessionCreate';
import { sessionDelete } from '../../../domain/usecase/session/SessionDelete';
import { d1AuditLogRepository } from '../../repository/d1/D1AuditLogRepository';
import { d1SessionRepository } from '../../repository/d1/D1SessionRepository';
import { d1SignInFailureRepository } from '../../repository/d1/D1SignInFailureRepository';
import { d1TenantRepository } from '../../repository/d1/D1TenantRepository';
import { d1UserRepository } from '../../repository/d1/D1UserRepository';
import { SESSION_COOKIE_NAME } from './authorization';
import { apiError, respondUseCaseError } from './errorResponse';
import { type HandlerDependencies, type HandlerMap, parseJson } from './handlerSupport';
import { sessionResolver } from './sessionResolver';
import { sessionUserView } from './sessionUserView';

const SESSION_MAX_AGE_SECONDS = 12 * 60 * 60;

export const sessionHandlers = (dependencies: HandlerDependencies): HandlerMap => {
  const { sql, runtime, passwordHasher, secureCookies } = dependencies;
  const sessionRepository = d1SessionRepository(sql);
  const auditLogRepository = d1AuditLogRepository(sql);
  const resolve = sessionResolver(dependencies);
  const view = sessionUserView(sql);

  return {
    'session.create': async (c) => {
      const body = await parseJson(c, sessionCreateSchema);
      if (!body.ok) {
        return body.response;
      }
      const result = await sessionCreate({
        userRepository: d1UserRepository(sql),
        signInFailureRepository: d1SignInFailureRepository(sql),
        sessionRepository,
        tenantRepository: d1TenantRepository(sql),
        auditLogRepository,
        passwordHasher,
        runtime,
      })(body.value.email, body.value.password, c.req.header('CF-Connecting-IP') ?? 'unknown');
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      const resolved = await resolve(result.value.token);
      if (resolved === null) {
        return apiError(c, 'invalid_credentials');
      }
      setCookie(c, SESSION_COOKIE_NAME, result.value.token, {
        httpOnly: true,
        secure: secureCookies,
        sameSite: 'Lax',
        path: '/',
        maxAge: SESSION_MAX_AGE_SECONDS,
      });
      const response: SessionCreateResponse = {
        user: await view(resolved),
        expiresAt: result.value.expiresAt,
      };
      return c.json(response, 200);
    },
    'session.read': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const response: SessionReadResponse = { user: await view(session) };
      return c.json(response, 200);
    },
    'session.delete': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const token = getCookie(c, SESSION_COOKIE_NAME);
      if (token !== undefined) {
        await sessionDelete({ sessionRepository, auditLogRepository, runtime })(
          token,
          session.user.id,
          session.user.tenantId,
        );
      }
      deleteCookie(c, SESSION_COOKIE_NAME, { path: '/' });
      return c.body(null, 204);
    },
  };
};
