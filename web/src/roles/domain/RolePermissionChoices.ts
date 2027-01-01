import { PERMISSIONS, type Permission } from '../../../../src/domain/entity/permission/Permission';
export interface PermissionChoice {
  readonly permission: Permission;
  readonly selected: boolean;
  readonly selectable: boolean;
}
export const permissionChoicesFor = (
  held: readonly Permission[],
  selected: readonly Permission[],
  role: { readonly kind: 'owner' | 'custom' | 'superAdmin' },
): PermissionChoice[] =>
  PERMISSIONS.map((permission) => ({
    permission,
    selected: selected.includes(permission),
    selectable: role.kind === 'custom' && held.includes(permission),
  }));
