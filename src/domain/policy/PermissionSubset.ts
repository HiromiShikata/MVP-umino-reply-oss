import type { Permission } from '../entity/permission/Permission';
export const holdsAllPermissions = (held: readonly Permission[], wanted: readonly Permission[]): boolean =>
  wanted.every((permission) => held.includes(permission));
