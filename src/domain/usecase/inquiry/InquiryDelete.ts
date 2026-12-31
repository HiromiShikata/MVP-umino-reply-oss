import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { RecordingFileStore } from '../adapter-interface/RecordingFileStore';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { InquiryDependencies } from './inquirySupport';
import { inquiryOrganizationIds } from './inquirySupport';

export type InquiryDeleteOutcome =
  { kind: 'deleted' } | { kind: 'notFound' } | { kind: 'recordingDeletionFailed'; cause: unknown };

export const inquiryDelete =
  (
    deps: InquiryDependencies & {
      runtime: RuntimePort;
      auditLogRepository: AuditLogRepository;
      recordingFileStore: RecordingFileStore;
    },
  ) =>
  async (input: { actor: AuthenticatedActor; tenantId: string; inquiryId: string }): Promise<InquiryDeleteOutcome> => {
    if (
      (await deps.inquiryRepository.find({
        tenantId: input.tenantId,
        inquiryId: input.inquiryId,
        organizationIds: await inquiryOrganizationIds(deps, input.actor),
      })) === null
    ) {
      return { kind: 'notFound' };
    }
    const recordingStorageKeys = await deps.inquiryRepository.listRecordingStorageKeys(input.inquiryId);
    try {
      for (const storageKey of recordingStorageKeys) await deps.recordingFileStore.delete(storageKey);
    } catch (cause) {
      return { kind: 'recordingDeletionFailed', cause };
    }
    await deps.inquiryRepository.delete(input.inquiryId);
    await deps.auditLogRepository.append({
      id: deps.runtime.newId(),
      tenantId: input.tenantId,
      actorUserId: input.actor.userId,
      action: 'inquiry.delete',
      targetType: 'inquiry',
      targetId: input.inquiryId,
      result: 'success',
      occurredAt: deps.runtime.nowIso(),
    });
    return { kind: 'deleted' };
  };
