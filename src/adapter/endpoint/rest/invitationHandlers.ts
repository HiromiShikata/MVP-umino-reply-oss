import { setCookie } from 'hono/cookie';
import type { InvitationCreateResponse, InvitationListItem, InvitationListResponse } from '../../../contract/v1/dto';
import { invitationAcceptSchema, invitationCreateSchema } from '../../../contract/v1/schemas';
import { MINIMUM_PASSWORD_LENGTH } from '../../../domain/usecase/account/AccountPasswordChange';
import { auditLogAppend } from '../../../domain/usecase/audit-log/AuditLogAppend';
import { invitationDeliver } from '../../../domain/usecase/invitation/InvitationDeliver';
import { SESSION_COOKIE_NAME } from './authorization';
import { apiError, respondUseCaseError } from './errorResponse';
import type { HandlerDependencies, HandlerMap } from './handlerSupport';
import { buildRestDependencies, type RestHandler, type RestHandlerDependencies } from './restDependencies';

const SESSION_MAX_AGE_SECONDS = 12 * 60 * 60;
const invitationHandlersFor = (deps: RestHandlerDependencies): Record<string, RestHandler> => ({
  'invitation.preview': async (c) => {
    const invitation = await deps.invitationRepository.findByTokenHash(
      await deps.runtime.hashSecret(c.req.param('invitationToken') ?? ''),
    );
    if (!invitation) return apiError(c, 'not_found');
    if (invitation.status !== 'pending' || Date.parse(deps.runtime.nowIso()) >= Date.parse(invitation.expiresAt))
      return apiError(c, 'invitation_unavailable');
    const tenant = await deps.tenantRepository.findById(invitation.tenantId);
    const role = await deps.roleRepository.findById(invitation.roleId);
    return c.json(
      {
        tenantName: tenant?.name ?? '',
        email: invitation.email,
        roleName: role?.name ?? '',
        expiresAt: invitation.expiresAt,
      },
      200,
    );
  },
  'invitation.accept': async (c) => {
    const body = await deps.parseJson(c, invitationAcceptSchema);
    if (!body.ok) return body.response;
    if (body.value.password.length < MINIMUM_PASSWORD_LENGTH)
      return apiError(c, 'invalid_input', `パスワードは ${MINIMUM_PASSWORD_LENGTH} 文字以上にしてください。`);
    const invitation = await deps.invitationRepository.findByTokenHash(
      await deps.runtime.hashSecret(c.req.param('invitationToken') ?? ''),
    );
    if (!invitation) return apiError(c, 'not_found');
    if (invitation.status !== 'pending' || Date.parse(deps.runtime.nowIso()) >= Date.parse(invitation.expiresAt))
      return apiError(c, 'invitation_unavailable');
    const tenant = await deps.tenantRepository.findById(invitation.tenantId);
    if (tenant?.status !== 'active') return apiError(c, 'invitation_unavailable');
    const role = await deps.roleRepository.findById(invitation.roleId);
    if (await deps.userRepository.findByEmail(invitation.email)) return apiError(c, 'conflict');
    const user = {
      id: deps.runtime.newId(),
      tenantId: role?.kind === 'superAdmin' ? null : invitation.tenantId,
      roleId: invitation.roleId,
      roleKind: role?.kind ?? 'custom',
      email: invitation.email,
      displayName: body.value.displayName,
      status: 'active' as const,
    };
    await deps.userRepository.insert(user, await deps.passwordHasher.hash(body.value.password));
    await deps.userOrganizationRepository.replaceForUser(
      user.id,
      role?.kind === 'superAdmin' ? [] : await deps.invitationRepository.listOrganizationIds(invitation.id),
    );
    await deps.invitationRepository.markAccepted(invitation.id);
    const token = deps.runtime.newSecret();
    const now = deps.runtime.nowIso();
    const expiresAt = new Date(Date.parse(now) + SESSION_MAX_AGE_SECONDS * 1000).toISOString();
    await deps.sessionRepository.insert({
      tokenHash: await deps.runtime.hashSecret(token),
      userId: user.id,
      expiresAt,
      createdAt: now,
    });
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId: invitation.tenantId,
      actorUserId: user.id,
      action: 'invitation.accept',
      targetType: 'invitation',
      targetId: invitation.id,
      result: 'success',
    });
    setCookie(c, SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: deps.secureCookies,
      sameSite: 'Lax',
      path: '/',
      maxAge: SESSION_MAX_AGE_SECONDS,
    });
    const resolved = await deps.resolve(token);
    const userView = resolved ? await deps.sessionUserView(resolved) : null;
    return c.json(
      {
        user:
          userView === null ? null : { ...userView, ...(role?.kind === 'superAdmin' ? { organizationIds: [] } : {}) },
        expiresAt,
      },
      200,
    );
  },
  'invitation.create': async (c) => {
    const session = deps.requireSession(c);
    if (!session) return apiError(c, 'unauthenticated');
    const body = await deps.parseJson(c, invitationCreateSchema);
    if (!body.ok) return body.response;
    const email = body.value.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return apiError(c, 'invalid_input');
    const tenantId = c.req.param('tenantId') ?? '';
    const role = await deps.roleRepository.findById(body.value.roleId);
    if (!role || role.tenantId !== tenantId) return apiError(c, 'invalid_input');
    if (role.kind === 'owner' && session.user.roleKind !== 'owner') return apiError(c, 'forbidden');
    if (
      !(await deps.roleRepository.listPermissions(role.id)).every((permission) =>
        session.permissions.includes(permission),
      )
    )
      return apiError(c, 'forbidden');
    if (await deps.userRepository.findByEmail(email)) return apiError(c, 'conflict');
    const delivered = await invitationDeliver({
      mail: deps.mail ?? null,
      runtime: deps.runtime,
      publicBaseUrl: deps.publicBaseUrl,
      productName: deps.productName,
    })({ tenantId, email, roleId: role.id, createdAt: deps.invitationCreatedAt ?? deps.runtime.nowIso() });
    if (!delivered.ok) return respondUseCaseError(c, delivered.error);
    const invitation = delivered.value;
    await deps.invitationRepository.insert(invitation);
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId,
      actorUserId: session.user.id,
      action: 'invitation.create',
      targetType: 'invitation',
      targetId: invitation.id,
      result: 'success',
    });
    const response: InvitationCreateResponse = {
      invitation: { id: invitation.id, email, roleId: role.id, expiresAt: invitation.expiresAt },
    };
    return c.json(response, 201);
  },
  'invitation.list': async (c) => {
    const now = Date.parse(deps.runtime.nowIso());
    const invitations = await deps.invitationRepository.listByTenant(c.req.param('tenantId') ?? '');
    const items: InvitationListItem[] = [];
    for (const invitation of invitations) {
      if (invitation.status !== 'pending') continue;
      const role = await deps.roleRepository.findById(invitation.roleId);
      if (role?.kind === 'superAdmin') continue;
      if (role)
        items.push({
          id: invitation.id,
          email: invitation.email,
          roleId: invitation.roleId,
          roleName: role.name,
          expiresAt: invitation.expiresAt,
          status: Date.parse(invitation.expiresAt) <= now ? 'expired' : 'pending',
        });
    }
    const response: InvitationListResponse = { invitations: items };
    return c.json(response, 200);
  },
});

export const invitationHandlers = (base: HandlerDependencies): HandlerMap =>
  invitationHandlersFor(buildRestDependencies(base));
