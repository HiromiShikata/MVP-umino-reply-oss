import type { UserDetailResponse, UserListItem, UserListResponse } from '../../../contract/v1/dto';
import { userUpdateSchema } from '../../../contract/v1/schemas';
import { auditLogAppend } from '../../../domain/usecase/audit-log/AuditLogAppend';
import { userList } from '../../../domain/usecase/user/UserList';
import { apiError } from './errorResponse';
import type { HandlerDependencies, HandlerMap } from './handlerSupport';
import { buildRestDependencies, type RestHandler, type RestHandlerDependencies } from './restDependencies';

const userHandlersFor = (deps: RestHandlerDependencies): Record<string, RestHandler> => ({
  'user.read': async (c) => {
    const user = await deps.userRepository.findById(c.req.param('userId') ?? '');
    if (!user || user.tenantId !== c.req.param('tenantId')) return apiError(c, 'not_found');
    const response: UserDetailResponse = {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        roleId: user.roleId,
        roleKind: user.roleKind === 'owner' ? 'owner' : 'custom',
        status: user.status,
      },
      organizationIds: await deps.userOrganizationRepository.listOrganizationIdsByUser(user.id),
      viewableOrganizationIds: await deps.userViewableOrganizationRepository.listOrganizationIdsByUser(user.id),
    };
    return c.json(response, 200);
  },
  'user.update': async (c) => {
    const session = deps.requireSession(c);
    if (!session) return apiError(c, 'unauthenticated');
    const body = await deps.parseJson(c, userUpdateSchema);
    if (!body.ok) return body.response;
    const tenantId = c.req.param('tenantId') ?? '';
    const user = await deps.userRepository.findById(c.req.param('userId') ?? '');
    const role = await deps.roleRepository.findById(body.value.roleId);
    if (!user || user.tenantId !== tenantId) return apiError(c, 'not_found');
    if (!role || role.tenantId !== tenantId) return apiError(c, 'invalid_input');
    if (session.user.roleKind !== 'owner' && (user.roleKind === 'owner' || role.kind === 'owner'))
      return apiError(c, 'forbidden');
    const targetPermissions = await deps.roleRepository.listPermissions(role.id);
    if (!targetPermissions.every((permission) => session.permissions.includes(permission)))
      return apiError(c, 'forbidden');
    const organizations = await deps.organizationRepository.listByTenant(tenantId);
    const validIds = new Set(organizations.map((organization) => organization.id));
    if ([...body.value.organizationIds, ...body.value.viewableOrganizationIds].some((id) => !validIds.has(id)))
      return apiError(c, 'invalid_input');
    const wasOwner = user.roleKind === 'owner' && user.status === 'active';
    const willBeOwner = role.kind === 'owner' && body.value.status === 'active';
    if (wasOwner && !willBeOwner && (await deps.userRepository.countActiveOwners(tenantId)) <= 1)
      return apiError(c, 'conflict', 'テナントには有効な Owner が 1 人以上必要です。');
    await deps.userRepository.update(user.id, role.id, body.value.status);
    await deps.userOrganizationRepository.replaceForUser(user.id, body.value.organizationIds);
    await deps.userViewableOrganizationRepository.replaceForUser(user.id, body.value.viewableOrganizationIds);
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId,
      actorUserId: session.user.id,
      action: 'user.update',
      targetType: 'user',
      targetId: user.id,
      result: 'success',
    });
    const updated = await deps.userRepository.findById(user.id);
    const response: UserDetailResponse = {
      user: {
        id: updated?.id ?? user.id,
        email: updated?.email ?? user.email,
        displayName: updated?.displayName ?? user.displayName,
        roleId: updated?.roleId ?? role.id,
        roleKind: updated?.roleKind === 'owner' ? 'owner' : 'custom',
        status: updated?.status ?? body.value.status,
      },
      organizationIds: await deps.userOrganizationRepository.listOrganizationIdsByUser(user.id),
      viewableOrganizationIds: await deps.userViewableOrganizationRepository.listOrganizationIdsByUser(user.id),
    };
    return c.json(response, 200);
  },
  'user.list': async (c) => {
    const tenantId = c.req.param('tenantId') ?? '';
    const users = await userList({ userRepository: deps.userRepository })(tenantId);
    const roleNames = new Map((await deps.roleRepository.listByTenant(tenantId)).map((role) => [role.id, role.name]));
    const organizationNames = new Map(
      (await deps.organizationRepository.listByTenant(tenantId)).map((organization) => [
        organization.id,
        organization.name,
      ]),
    );
    const items: UserListItem[] = [];
    for (const user of users.filter((item) => item.roleKind !== 'superAdmin')) {
      const organizationIds = await deps.userOrganizationRepository.listOrganizationIdsByUser(user.id);
      items.push({
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        roleId: user.roleId,
        roleKind: user.roleKind === 'owner' ? 'owner' : 'custom',
        status: user.status,
        roleName: roleNames.get(user.roleId) ?? '',
        organizationNames: organizationIds.flatMap((id) => organizationNames.get(id) ?? []),
      });
    }
    const response: UserListResponse = { users: items };
    return c.json(response, 200);
  },
});

export const userHandlers = (base: HandlerDependencies): HandlerMap => userHandlersFor(buildRestDependencies(base));
