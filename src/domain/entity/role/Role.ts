export type RoleKind = 'superAdmin' | 'owner' | 'custom';

export interface Role {
  readonly id: string;
  readonly tenantId: string | null;
  readonly kind: RoleKind;
  readonly name: string;
}
