import type { Context, MiddlewareHandler } from 'hono';
import type { EndpointDefinition } from '../../../contract/v1/endpoints';
import { type AccessRequirement, decideTenantAccess } from '../../../domain/policy/AccessDecision';
import type { AppBindings } from './AppContext';
import { apiError } from './errorResponse';

export const SESSION_COOKIE_NAME = 'sample-kobo_reply_session';

export const authorizeEndpoint =
  (endpoint: EndpointDefinition): MiddlewareHandler<AppBindings> =>
  async (c: Context<AppBindings>, next) => {
    const auth = endpoint.auth;
    if (auth.kind === 'public') {
      return next();
    }
    const session = c.get('session');
    if (session === null) {
      return apiError(c, 'unauthenticated');
    }
    const requirement: AccessRequirement =
      auth.kind === 'permission'
        ? { kind: 'permission', permission: auth.permission }
        : { kind: auth.kind === 'superAdmin' ? 'superAdmin' : 'signedIn' };
    const tenantId = c.req.param('tenantId');
    if (tenantId === undefined) {
      if (requirement.kind === 'superAdmin' && session.actor.roleKind !== 'superAdmin') {
        return apiError(c, 'forbidden');
      }
      return next();
    }
    const outcome = decideTenantAccess(session.actor, tenantId, requirement);
    if (outcome === 'notFound') {
      return apiError(c, 'not_found');
    }
    if (outcome === 'forbidden') {
      return apiError(c, 'forbidden');
    }
    return next();
  };
