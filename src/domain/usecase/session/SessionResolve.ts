import type { Permission } from '../../entity/permission/Permission';
import type { User } from '../../entity/user/User';
import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { RoleRepository } from '../adapter-interface/repository/RoleRepository';
import type { SessionRepository } from '../adapter-interface/repository/SessionRepository';
import type { TenantRepository } from '../adapter-interface/repository/TenantRepository';

export interface ResolvedSession {
  readonly user: User;
  readonly actor: AuthenticatedActor;
  readonly permissions: readonly Permission[];
}

export const sessionResolve =
  (deps: {
    readonly sessionRepository: SessionRepository;
    readonly roleRepository: RoleRepository;
    readonly tenantRepository: TenantRepository;
    readonly runtime: RuntimePort;
  }) =>
  async (token: string): Promise<ResolvedSession | null> => {
    const user = await deps.sessionRepository.findActiveUserByTokenHash(
      await deps.runtime.hashSecret(token),
      deps.runtime.nowIso(),
    );
    if (user === null || user.status !== 'active') {
      return null;
    }
    if (user.tenantId !== null) {
      const tenant = await deps.tenantRepository.findById(user.tenantId);
      if (tenant === null || tenant.status !== 'active') {
        return null;
      }
    }
    const permissions = await deps.roleRepository.listPermissions(user.roleId);
    return {
      user,
      permissions,
      actor: {
        userId: user.id,
        tenantId: user.tenantId,
        roleKind: user.roleKind,
        permissions,
      },
    };
  };
