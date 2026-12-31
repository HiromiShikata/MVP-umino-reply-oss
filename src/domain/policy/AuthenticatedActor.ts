import type { Permission } from '../entity/permission/Permission';
import type { RoleKind } from '../entity/role/Role';

export interface AuthenticatedActor {
  readonly userId: string;
  readonly tenantId: string | null;
  readonly roleKind: RoleKind;
  readonly permissions: readonly Permission[];
}
