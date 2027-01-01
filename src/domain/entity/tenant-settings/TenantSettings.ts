export interface TenantSettings {
  readonly tenantId: string;
  readonly companyName: string;
  readonly contactEmail: string | null;
  readonly recordingRetentionDays: number;
  readonly transcriptRetentionDays: number;
  readonly aiMonthlyLimitYen: number;
}
