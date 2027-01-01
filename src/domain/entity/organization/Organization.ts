export interface Organization {
  readonly id: string;
  readonly tenantId: string;
  readonly parentOrganizationId: string | null;
  readonly name: string;
}
