import type {
  RoleCreateRequest,
  RoleCreateResponse,
  RoleListResponse,
  RoleSummary,
  RoleUpdateRequest,
} from '../../../contract/v1/dto';
import { roleCreateSchema, roleUpdateSchema } from '../../../contract/v1/schemas';
import type { Permission } from '../../../domain/entity/permission/Permission';
import type { Role } from '../../../domain/entity/role/Role';
import { roleCreate } from '../../../domain/usecase/role/RoleCreate';
import { roleDelete } from '../../../domain/usecase/role/RoleDelete';
import { roleList } from '../../../domain/usecase/role/RoleList';
import { roleRead } from '../../../domain/usecase/role/RoleRead';
import { roleUpdate } from '../../../domain/usecase/role/RoleUpdate';
import { d1AuditLogRepository } from '../../repository/d1/D1AuditLogRepository';
import { d1RoleRepository } from '../../repository/d1/D1RoleRepository';
import { apiError, respondUseCaseError } from './errorResponse';
import { type HandlerDependencies, type HandlerMap, parseJson } from './handlerSupport';

const toRoleSummary = (role: Role, permissions: readonly Permission[], userCount: number): RoleSummary => ({
  id: role.id,
  name: role.name,
  kind: role.kind === 'owner' ? 'owner' : 'custom',
  permissions,
  userCount,
});

export const roleHandlers = ({ sql, runtime }: HandlerDependencies): HandlerMap => {
  const roleRepository = d1RoleRepository(sql);
  const auditLogRepository = d1AuditLogRepository(sql);

  const userCountOf = async (tenantId: string, roleId: string): Promise<number> =>
    (await roleRepository.userCountsByTenant(tenantId)).get(roleId) ?? 0;

  return {
    'role.list': async (c) => {
      const tenantId = c.req.param('tenantId') ?? '';
      const roles = await roleList({ roleRepository })(tenantId);
      const userCounts = await roleRepository.userCountsByTenant(tenantId);
      const response: RoleListResponse = {
        roles: roles.map(({ role, permissions }) => toRoleSummary(role, permissions, userCounts.get(role.id) ?? 0)),
      };
      return c.json(response, 200);
    },
    'role.create': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const body = await parseJson(c, roleCreateSchema);
      if (!body.ok) {
        return body.response;
      }
      const input: RoleCreateRequest = body.value;
      const tenantId = c.req.param('tenantId') ?? '';
      const result = await roleCreate({ roleRepository, auditLogRepository, runtime })(
        session.user.id,
        tenantId,
        input.name,
        input.permissions,
        session.user.roleKind === 'owner' ? input.permissions : session.actor.permissions,
      );
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      const response: RoleCreateResponse = { role: toRoleSummary(result.value, input.permissions, 0) };
      return c.json(response, 201);
    },
    'role.read': async (c) => {
      const result = await roleRead({ roleRepository })(c.req.param('tenantId') ?? '', c.req.param('roleId') ?? '');
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      return c.json(
        toRoleSummary(
          result.value.role,
          result.value.permissions,
          await userCountOf(c.req.param('tenantId') ?? '', result.value.role.id),
        ),
        200,
      );
    },
    'role.update': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const body = await parseJson(c, roleUpdateSchema);
      if (!body.ok) {
        return body.response;
      }
      const input: RoleUpdateRequest = body.value;
      const result = await roleUpdate({ roleRepository, auditLogRepository, runtime })({
        actorUserId: session.user.id,
        actorPermissions: session.actor.permissions,
        tenantId: c.req.param('tenantId') ?? '',
        roleId: c.req.param('roleId') ?? '',
        name: input.name,
        permissions: input.permissions,
      });
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      return c.json(
        toRoleSummary(
          result.value.role,
          result.value.permissions,
          await userCountOf(c.req.param('tenantId') ?? '', result.value.role.id),
        ),
        200,
      );
    },
    'role.delete': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const result = await roleDelete({ roleRepository, auditLogRepository, runtime })({
        actorUserId: session.user.id,
        actorPermissions: session.actor.permissions,
        tenantId: c.req.param('tenantId') ?? '',
        roleId: c.req.param('roleId') ?? '',
      });
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      return c.body(null, 204);
    },
  };
};
