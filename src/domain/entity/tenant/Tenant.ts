export type TenantStatus = 'active' | 'suspended';

export interface Tenant {
  readonly id: string;
  readonly name: string;
  readonly status: TenantStatus;
  readonly createdAt: string;
}

export const AI_MONTHLY_CAP_YEN = 10000;
