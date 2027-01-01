import type { ApiSessionUser } from '../../../contract/v1/dto';
import type { Permission } from '../../../domain/entity/permission/Permission';
import type { ResolvedSession } from '../../../domain/usecase/session/SessionResolve';
import { d1RoleRepository } from '../../repository/d1/D1RoleRepository';
import { d1TenantRepository } from '../../repository/d1/D1TenantRepository';
import type { SqlClient } from '../../repository/SqlClient';

export const sessionUserView =
  (sql: SqlClient) =>
  async (session: ResolvedSession): Promise<ApiSessionUser> => {
    const role = await d1RoleRepository(sql).findById(session.user.roleId);
    const tenant =
      session.user.tenantId === null ? null : await d1TenantRepository(sql).findById(session.user.tenantId);
    return {
      id: session.user.id,
      email: session.user.email,
      displayName: session.user.displayName,
      roleKind: session.user.roleKind,
      roleName: role?.name ?? '',
      tenantId: session.user.tenantId,
      tenantName: tenant?.name ?? null,
      permissions: session.permissions as Permission[],
    };
  };
