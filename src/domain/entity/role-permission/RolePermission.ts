import type { Permission } from '../permission/Permission';

export interface RolePermission {
  readonly roleId: string;
  readonly permission: Permission;
}
