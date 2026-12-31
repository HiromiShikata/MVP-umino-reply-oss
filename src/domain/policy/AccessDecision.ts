import type { Permission } from '../entity/permission/Permission';
import type { AuthenticatedActor } from './AuthenticatedActor';

export type AccessRequirement =
  | { readonly kind: 'signedIn' }
  | { readonly kind: 'superAdmin' }
  | { readonly kind: 'permission'; readonly permission: Permission };

export type AccessOutcome = 'allowed' | 'notFound' | 'forbidden';

export const decideTenantAccess = (
  actor: AuthenticatedActor,
  tenantId: string,
  requirement: AccessRequirement,
): AccessOutcome => {
  const isSuperAdmin = actor.roleKind === 'superAdmin';
  if (!isSuperAdmin && actor.tenantId !== tenantId) {
    return 'notFound';
  }
  switch (requirement.kind) {
    case 'signedIn':
      return isSuperAdmin ? 'forbidden' : 'allowed';
    case 'superAdmin':
      return isSuperAdmin ? 'allowed' : 'forbidden';
    case 'permission': {
      if (isSuperAdmin) {
        return 'forbidden';
      }
      if (actor.roleKind === 'owner') {
        return 'allowed';
      }
      return actor.permissions.includes(requirement.permission) ? 'allowed' : 'forbidden';
    }
  }
};
