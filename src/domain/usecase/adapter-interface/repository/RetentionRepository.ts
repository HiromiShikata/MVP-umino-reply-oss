export interface TenantRetentionPolicy {
  readonly tenantId: string;
  readonly recordingRetentionDays: number;
  readonly transcriptRetentionDays: number;
}

export interface RetentionRepository {
  listTenantPolicies(): Promise<TenantRetentionPolicy[]>;
  listRecordingKeysStartedBefore(tenantId: string, cutoffIso: string): Promise<string[]>;
  listRecordingKeysOfInquiriesCreatedBefore(tenantId: string, cutoffIso: string): Promise<string[]>;
  clearRecordingsStartedBefore(tenantId: string, cutoffIso: string): Promise<number>;
  deleteInquiriesCreatedBefore(tenantId: string, cutoffIso: string): Promise<number>;
}
