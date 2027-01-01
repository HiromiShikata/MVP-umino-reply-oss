import type { RoleKind } from '../role/Role';

export type UserStatus = 'active' | 'suspended';

export interface User {
  readonly id: string;
  readonly tenantId: string | null;
  readonly roleId: string;
  readonly roleKind: RoleKind;
  readonly email: string;
  readonly displayName: string;
  readonly status: UserStatus;
}

export interface UserCredential {
  readonly user: User;
  readonly passwordHash: string;
}
