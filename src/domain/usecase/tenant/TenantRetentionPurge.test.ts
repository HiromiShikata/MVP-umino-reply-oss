import { describe, expect, it } from 'vitest';
import { tenantRetentionPurge } from './TenantRetentionPurge';

const NOW = '2026-12-28T00:00:00.000Z';

const createRecordingFileStore = (deletedKeys: string[] = []) => ({
  delete: async (storageKey: string) => {
    deletedKeys.push(storageKey);
  },
});

describe('tenantRetentionPurge with in-memory repositories', () => {
  it('continues purging later tenants and rejects with the earlier tenant error', async () => {
    const tenantAError = new Error('tenant A failed');
    const purgedTenants: string[] = [];
    const purge = tenantRetentionPurge({
      retentionRepository: {
        listTenantPolicies: async () => [
          { tenantId: 'tenant-a', recordingRetentionDays: 30, transcriptRetentionDays: 60 },
          { tenantId: 'tenant-b', recordingRetentionDays: 30, transcriptRetentionDays: 60 },
        ],
        clearRecordingsStartedBefore: async (tenantId) => {
          if (tenantId === 'tenant-a') throw tenantAError;
          purgedTenants.push(tenantId);
          return 0;
        },
        deleteInquiriesCreatedBefore: async (tenantId) => {
          purgedTenants.push(tenantId);
          return 0;
        },
        listRecordingKeysStartedBefore: async () => [],
        listRecordingKeysOfInquiriesCreatedBefore: async () => [],
      },
      recordingFileStore: createRecordingFileStore(),
    });

    let thrown: unknown;
    try {
      await purge(NOW);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(AggregateError);
    expect((thrown as AggregateError).errors).toContain(tenantAError);
    expect(purgedTenants).toContain('tenant-b');
  });

  it('deletes expired recording objects before clearing their keys', async () => {
    const events: string[] = [];
    const purge = tenantRetentionPurge({
      retentionRepository: {
        listTenantPolicies: async () => [
          { tenantId: 'tenant-a', recordingRetentionDays: 30, transcriptRetentionDays: 60 },
        ],
        listRecordingKeysStartedBefore: async () => ['recording/expired-a', 'recording/expired-b'],
        listRecordingKeysOfInquiriesCreatedBefore: async () => [],
        clearRecordingsStartedBefore: async () => {
          events.push('clear-recordings');
          return 2;
        },
        deleteInquiriesCreatedBefore: async () => 0,
      },
      recordingFileStore: {
        delete: async (storageKey: string) => {
          events.push(`delete:${storageKey}`);
        },
      },
    });

    await purge(NOW);

    expect(events).toEqual(['delete:recording/expired-a', 'delete:recording/expired-b', 'clear-recordings']);
  });

  it('deletes recordings of expired inquiries before deleting their rows', async () => {
    const events: string[] = [];
    const purge = tenantRetentionPurge({
      retentionRepository: {
        listTenantPolicies: async () => [
          { tenantId: 'tenant-a', recordingRetentionDays: 30, transcriptRetentionDays: 60 },
        ],
        listRecordingKeysStartedBefore: async () => [],
        listRecordingKeysOfInquiriesCreatedBefore: async () => ['recording/inquiry-a', 'recording/inquiry-b'],
        clearRecordingsStartedBefore: async () => 0,
        deleteInquiriesCreatedBefore: async () => {
          events.push('delete-inquiries');
          return 2;
        },
      },
      recordingFileStore: {
        delete: async (storageKey: string) => {
          events.push(`delete:${storageKey}`);
        },
      },
    });

    await purge(NOW);

    expect(events).toEqual(['delete:recording/inquiry-a', 'delete:recording/inquiry-b', 'delete-inquiries']);
  });

  it('keeps failed recording keys and still reports an earlier tenant failure', async () => {
    const recordingDeleteError = new Error('recording delete failed for tenant-a');
    const laterTenantError = new Error('tenant-b failed');
    const clearCalls: string[] = [];
    const inquiryDeleteCalls: string[] = [];
    const purge = tenantRetentionPurge({
      retentionRepository: {
        listTenantPolicies: async () => [
          { tenantId: 'tenant-a', recordingRetentionDays: 30, transcriptRetentionDays: 60 },
          { tenantId: 'tenant-b', recordingRetentionDays: 30, transcriptRetentionDays: 60 },
        ],
        listRecordingKeysStartedBefore: async (tenantId: string) =>
          tenantId === 'tenant-a' ? ['recording/failing'] : [],
        listRecordingKeysOfInquiriesCreatedBefore: async () => [],
        clearRecordingsStartedBefore: async (tenantId: string) => {
          clearCalls.push(tenantId);
          if (tenantId === 'tenant-b') throw laterTenantError;
          return 1;
        },
        deleteInquiriesCreatedBefore: async (tenantId: string) => {
          inquiryDeleteCalls.push(tenantId);
          return 0;
        },
      },
      recordingFileStore: {
        delete: async () => {
          throw recordingDeleteError;
        },
      },
    });

    let thrown: unknown;
    try {
      await purge(NOW);
    } catch (error) {
      thrown = error;
    }

    expect(clearCalls).not.toContain('tenant-a');
    expect(inquiryDeleteCalls).not.toContain('tenant-a');
    expect(clearCalls).toContain('tenant-b');
    expect(thrown).toBeInstanceOf(AggregateError);
    expect((thrown as AggregateError).errors).toEqual([recordingDeleteError, laterTenantError]);
  });
});
