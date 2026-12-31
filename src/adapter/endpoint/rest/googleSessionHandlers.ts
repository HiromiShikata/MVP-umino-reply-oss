import { setCookie } from 'hono/cookie';
import type { AuthConfigResponse, SessionCreateResponse } from '../../../contract/v1/dto';
import { googleSignInSchema } from '../../../contract/v1/schemas';
import { auditLogAppend } from '../../../domain/usecase/audit-log/AuditLogAppend';
import { SESSION_COOKIE_NAME } from './authorization';
import { apiError } from './errorResponse';
import type { HandlerDependencies, HandlerMap } from './handlerSupport';
import { buildRestDependencies, type RestHandler, type RestHandlerDependencies } from './restDependencies';

const SESSION_MAX_AGE_SECONDS = 12 * 60 * 60;
const googleSessionHandlersFor = (deps: RestHandlerDependencies): Record<string, RestHandler> => ({
  'auth.config': async (c) => {
    const response: AuthConfigResponse = { googleClientId: deps.googleClientId ?? null };
    return c.json(response, 200);
  },
  'session.google': async (c) => {
    const body = await deps.parseJson(c, googleSignInSchema);
    if (!body.ok) return body.response;
    const verified = deps.googleIdTokenVerifier ? await deps.googleIdTokenVerifier.verify(body.value.idToken) : null;
    const email = verified?.email.trim().toLowerCase();
    const audit = auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime });
    if (!email) {
      await audit({
        tenantId: null,
        actorUserId: null,
        action: 'session.create',
        targetType: 'user',
        targetId: null,
        result: 'failure',
      });
      return apiError(c, 'invalid_credentials');
    }
    let credential = await deps.userRepository.findCredentialByEmail(email);
    if (credential === null) {
      const invitation = await deps.invitationRepository.findPendingByEmail(email);
      const tenant = invitation ? await deps.tenantRepository.findById(invitation.tenantId) : null;
      if (
        !invitation ||
        Date.parse(deps.runtime.nowIso()) >= Date.parse(invitation.expiresAt) ||
        tenant?.status !== 'active'
      ) {
        await audit({
          tenantId: invitation?.tenantId ?? null,
          actorUserId: null,
          action: 'session.create',
          targetType: 'user',
          targetId: null,
          result: 'failure',
        });
        return apiError(c, 'invalid_credentials');
      }
      const role = await deps.roleRepository.findById(invitation.roleId);
      const user = {
        id: deps.runtime.newId(),
        tenantId: invitation.tenantId,
        roleId: invitation.roleId,
        roleKind: (role?.kind ?? 'custom') as 'owner' | 'custom',
        email,
        displayName: email.split('@')[0] ?? email,
        status: 'active' as const,
      };
      await deps.userRepository.insert(user, await deps.passwordHasher.hash(deps.runtime.newSecret()));
      await deps.userOrganizationRepository.replaceForUser(
        user.id,
        await deps.invitationRepository.listOrganizationIds(invitation.id),
      );
      await deps.invitationRepository.markAccepted(invitation.id);
      credential = await deps.userRepository.findCredentialByEmail(email);
    }
    if (!credential) return apiError(c, 'invalid_credentials');
    const tenant = credential.user.tenantId ? await deps.tenantRepository.findById(credential.user.tenantId) : null;
    if (credential.user.status !== 'active' || (tenant && tenant.status !== 'active')) {
      await audit({
        tenantId: credential.user.tenantId,
        actorUserId: credential.user.id,
        action: 'session.create',
        targetType: 'user',
        targetId: credential.user.id,
        result: 'failure',
      });
      return apiError(c, 'invalid_credentials');
    }
    const token = deps.runtime.newSecret();
    const now = deps.runtime.nowIso();
    const expiresAt = new Date(Date.parse(now) + SESSION_MAX_AGE_SECONDS * 1000).toISOString();
    await deps.sessionRepository.insert({
      tokenHash: await deps.runtime.hashSecret(token),
      userId: credential.user.id,
      expiresAt,
      createdAt: now,
    });
    await audit({
      tenantId: credential.user.tenantId,
      actorUserId: credential.user.id,
      action: 'session.create',
      targetType: 'user',
      targetId: credential.user.id,
      result: 'success',
    });
    const resolved = await deps.resolve(token);
    if (!resolved) return apiError(c, 'invalid_credentials');
    setCookie(c, SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: deps.secureCookies,
      sameSite: 'Lax',
      path: '/',
      maxAge: SESSION_MAX_AGE_SECONDS,
    });
    const response: SessionCreateResponse = { user: await deps.sessionUserView(resolved), expiresAt };
    return c.json(response, 200);
  },
});

export const googleSessionHandlers = (base: HandlerDependencies): HandlerMap =>
  googleSessionHandlersFor(buildRestDependencies(base));
