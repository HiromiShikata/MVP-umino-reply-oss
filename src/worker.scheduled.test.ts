import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const recordingFileStore = { delete: vi.fn(async () => {}) };
  const purge = vi.fn(async () => ({ deletedInquiries: 0, clearedRecordings: 0 }));
  return {
    recordingFileStore,
    purge,
    r2RecordingFileStore: vi.fn(() => recordingFileStore),
    tenantRetentionPurge: vi.fn(() => purge),
  };
});

vi.mock('./adapter/repository/r2/R2RecordingFileStore', () => ({ r2RecordingFileStore: mocks.r2RecordingFileStore }));
vi.mock('./domain/usecase/tenant/TenantRetentionPurge', () => ({ tenantRetentionPurge: mocks.tenantRetentionPurge }));

import worker from './worker';

describe('worker scheduled handler', () => {
  it('purges retention data with the recordings bucket and passes the work to waitUntil', async () => {
    const recordings = { delete: vi.fn() };
    const waitUntil = vi.fn((work: Promise<unknown>) => work);
    const env = { DB: {}, ASSETS: {}, RECORDINGS: recordings, INQUIRY_SERVICE_STATE: 'released' };
    const context = { waitUntil };

    await worker.scheduled({} as ScheduledController, env as never, context as never);
    await vi.waitFor(() => expect(waitUntil).toHaveBeenCalledOnce());

    expect(mocks.r2RecordingFileStore).toHaveBeenCalledWith(recordings);
    expect(mocks.tenantRetentionPurge).toHaveBeenCalledWith({
      retentionRepository: expect.anything(),
      recordingFileStore: mocks.recordingFileStore,
    });
    expect(mocks.purge).toHaveBeenCalledOnce();
  });
});
