import type { RecordingFileStore } from '../adapter-interface/RecordingFileStore';
import type { RetentionRepository } from '../adapter-interface/repository/RetentionRepository';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface TenantRetentionPurgeResult {
  readonly deletedInquiries: number;
  readonly clearedRecordings: number;
}

export const tenantRetentionPurge =
  (deps: {
    readonly retentionRepository: RetentionRepository;
    readonly recordingFileStore: Pick<RecordingFileStore, 'delete'>;
  }) =>
  async (nowIso: string): Promise<TenantRetentionPurgeResult> => {
    const nowMs = Date.parse(nowIso);
    if (Number.isNaN(nowMs)) {
      throw new Error('tenantRetentionPurge needs a UTC ISO-8601 time');
    }
    let deletedInquiries = 0;
    let clearedRecordings = 0;
    const failures: unknown[] = [];
    for (const policy of await deps.retentionRepository.listTenantPolicies()) {
      try {
        const recordingCutoff = new Date(nowMs - policy.recordingRetentionDays * DAY_MS).toISOString();
        const transcriptCutoff = new Date(nowMs - policy.transcriptRetentionDays * DAY_MS).toISOString();
        const recordingKeys = await deps.retentionRepository.listRecordingKeysStartedBefore(
          policy.tenantId,
          recordingCutoff,
        );
        for (const storageKey of recordingKeys) {
          await deps.recordingFileStore.delete(storageKey);
        }
        clearedRecordings += await deps.retentionRepository.clearRecordingsStartedBefore(
          policy.tenantId,
          recordingCutoff,
        );
        const inquiryRecordingKeys = await deps.retentionRepository.listRecordingKeysOfInquiriesCreatedBefore(
          policy.tenantId,
          transcriptCutoff,
        );
        for (const storageKey of inquiryRecordingKeys) {
          await deps.recordingFileStore.delete(storageKey);
        }
        deletedInquiries += await deps.retentionRepository.deleteInquiriesCreatedBefore(
          policy.tenantId,
          transcriptCutoff,
        );
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length > 0) {
      throw new AggregateError(failures, 'tenantRetentionPurge failed for some tenants');
    }
    return { deletedInquiries, clearedRecordings };
  };
