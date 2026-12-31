import { describe, expect, it, vi } from 'vitest';
import type { RecordingFileStore } from '../adapter-interface/RecordingFileStore';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { InquiryRepository } from '../adapter-interface/repository/InquiryRepository';
import type { OrganizationRepository } from '../adapter-interface/repository/OrganizationRepository';
import { inquiryDelete } from './InquiryDelete';

const actor = {
  userId: 'user-1',
  tenantId: 'tenant-1',
  roleKind: 'owner' as const,
  permissions: ['InquiryHandling' as const],
};

const createDependencies = (recordingKeys: string[]) => {
  const inquiryRepository: InquiryRepository & { deleted: string[] } = {
    deleted: [],
    listHandlingUsers: async () => [],
    list: async () => [],
    find: async () => ({
      id: 'inquiry-1',
      channel: 'phone',
      createdAt: '2026-12-29T00:00:00.000Z',
      organizationId: null,
      organizationName: null,
      assigneeUserId: null,
      assigneeName: null,
      inquiryStatus: 'open',
      handoffStatus: null,
      handoffReason: null,
      question: '',
    }),
    listMessages: async () => [],
    findHandoff: async () => null,
    findCall: async () => null,
    listRecordingStorageKeys: async () => recordingKeys,
    insertMessage: async () => undefined,
    updateHandoff: async () => undefined,
    hasHandoff: async () => false,
    updateAssignee: async () => undefined,
    reportError: async () => undefined,
    delete: async (inquiryId) => {
      inquiryRepository.deleted.push(inquiryId);
    },
  };
  const recordings: RecordingFileStore = {
    put: async () => undefined,
    get: async () => null,
    delete: vi.fn(),
  };
  const auditLogRepository = { append: vi.fn() } as unknown as AuditLogRepository;
  const runtime = {
    nowIso: () => '2026-12-30T00:00:00.000Z',
    newId: () => 'audit-1',
    newSecret: () => 'secret',
    hashSecret: async (secret: string) => secret,
  };
  return {
    deps: {
      inquiryRepository,
      organizationRepository: { listByTenant: async () => [] } as unknown as OrganizationRepository,
      userViewableOrganizationRepository: {
        listOrganizationIdsByUser: async () => [],
        replaceForUser: async () => undefined,
      },
      recordingFileStore: recordings,
      auditLogRepository,
      runtime,
    },
    inquiryRepository,
    recordings,
    auditLogRepository,
  };
};

describe('inquiryDelete', () => {
  it('deletes every recording key before deleting the inquiry and audits success', async () => {
    const fixture = createDependencies(['recording-a', 'recording-b']);
    const outcome = await inquiryDelete(fixture.deps)({ actor, tenantId: 'tenant-1', inquiryId: 'inquiry-1' });
    expect(outcome).toEqual({ kind: 'deleted' });
    expect(fixture.recordings.delete).toHaveBeenNthCalledWith(1, 'recording-a');
    expect(fixture.recordings.delete).toHaveBeenNthCalledWith(2, 'recording-b');
    expect(fixture.inquiryRepository.deleted).toEqual(['inquiry-1']);
    expect(fixture.auditLogRepository.append).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'inquiry.delete', result: 'success' }),
    );
  });

  it('returns notFound without touching recordings or records', async () => {
    const fixture = createDependencies(['recording-a']);
    fixture.inquiryRepository.find = async () => null;
    const outcome = await inquiryDelete(fixture.deps)({ actor, tenantId: 'tenant-1', inquiryId: 'inquiry-1' });
    expect(outcome).toEqual({ kind: 'notFound' });
    expect(fixture.recordings.delete).not.toHaveBeenCalled();
    expect(fixture.inquiryRepository.deleted).toEqual([]);
    expect(fixture.auditLogRepository.append).not.toHaveBeenCalled();
  });

  it('returns recordingDeletionFailed without deleting records or auditing success', async () => {
    const fixture = createDependencies(['recording-a']);
    const cause = new Error('recording store unavailable');
    vi.mocked(fixture.recordings.delete).mockRejectedValueOnce(cause);
    const outcome = await inquiryDelete(fixture.deps)({ actor, tenantId: 'tenant-1', inquiryId: 'inquiry-1' });
    expect(outcome).toEqual({ kind: 'recordingDeletionFailed', cause });
    expect(fixture.inquiryRepository.deleted).toEqual([]);
    expect(fixture.auditLogRepository.append).not.toHaveBeenCalled();
  });
});
