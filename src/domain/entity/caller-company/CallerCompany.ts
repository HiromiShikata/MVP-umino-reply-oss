export interface CallerCompany {
  readonly id: string;
  readonly tenantId: string;
  readonly name: string;
  readonly industryId: string | null;
  readonly phoneNumbers: readonly string[];
  readonly updatedAt: string;
}
