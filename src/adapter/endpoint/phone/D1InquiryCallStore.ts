import { inquiryRecordingStorageKey } from '../../../domain/policy/InquiryRecordingStorageKey';
import { japanCalendarMonth } from '../../../domain/policy/JapanCalendarMonth';
import { transcriptionCostMicroYen } from '../../../domain/policy/PhoneAiCost';
import type { InquiryHandoffNotifier } from '../../../domain/usecase/adapter-interface/InquiryHandoffNotifier';
import type { RecordingFileStore } from '../../../domain/usecase/adapter-interface/RecordingFileStore';
import { sumStoredAiCostMicroYen } from '../../repository/d1/D1AiUsage';
import { d1InquiryCallRepository } from '../../repository/d1/D1InquiryCallRepository';
import type { SqlClient } from '../../repository/SqlClient';
import type { HandoffReason, InquiryCallStore } from './InquiryCallSession';

const decodeBase64 = (payload: string): Uint8Array => Uint8Array.from(atob(payload), (char) => char.charCodeAt(0));

const concatenate = (parts: readonly Uint8Array[]): Uint8Array => {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
};

export const createD1InquiryCallStore = (deps: {
  readonly sql: SqlClient;
  readonly recordings: RecordingFileStore;
  readonly tenantId: string;
  readonly inquiryId: string;
  readonly clock: () => string;
  readonly newId: () => string;
  readonly handoffNotifier: InquiryHandoffNotifier;
}): InquiryCallStore => {
  const repository = d1InquiryCallRepository(deps.sql);
  const buffer: Uint8Array[] = [];
  let receivedAudioBytes = 0;
  let recordingGranted = false;
  let ended = false;
  return {
    async recordConsent(consentType, granted) {
      if (consentType === 'recording') recordingGranted = granted;
      await repository.recordConsent({
        id: deps.newId(),
        callId: deps.inquiryId,
        consentType,
        granted,
        occurredAt: deps.clock(),
      });
    },
    async appendTranscriptSegment({ speaker, text, startOffsetMs }) {
      await repository.appendTranscriptSegment({
        id: deps.newId(),
        callId: deps.inquiryId,
        startOffsetMs,
        speaker,
        text,
        occurredAt: deps.clock(),
      });
    },
    appendRecordingAudio(payloadBase64) {
      buffer.push(decodeBase64(payloadBase64));
    },
    recordReceivedAudio(payloadBase64) {
      receivedAudioBytes += decodeBase64(payloadBase64).length;
    },
    async recordHandoff(reason: HandoffReason) {
      const stored = await repository.recordHandoff({ id: deps.newId(), callId: deps.inquiryId, reason });
      if (stored) await deps.handoffNotifier.notify({ tenantId: deps.tenantId, inquiryId: deps.inquiryId });
    },
    async recordContactPhone(phone) {
      await repository.setHandoffContactPhone({ callId: deps.inquiryId, phone });
    },
    async withdrawCallContent(withdrawnAt) {
      recordingGranted = false;
      buffer.length = 0;
      await deps.recordings.delete(inquiryRecordingStorageKey({ tenantId: deps.tenantId, inquiryId: deps.inquiryId }));
      await repository.withdrawCallContent({
        callId: deps.inquiryId,
        withdrawnAt,
        ids: [deps.newId(), deps.newId()],
      });
    },
    async endCall(endedAt) {
      if (ended) return;
      ended = true;
      const input = { tenantId: deps.tenantId, inquiryId: deps.inquiryId };
      let recordingStorageKey: string | null = null;
      if (recordingGranted && buffer.length > 0) {
        recordingStorageKey = inquiryRecordingStorageKey(input);
        await deps.recordings.put(recordingStorageKey, concatenate(buffer));
      }
      buffer.length = 0;
      await repository.finishCall({
        inquiryId: deps.inquiryId,
        endedAt,
        recordingStorageKey,
      });
      const costMicroYen = transcriptionCostMicroYen(receivedAudioBytes / 8000);
      if (costMicroYen > 0)
        await deps.sql.run(
          'INSERT INTO ai_usage_records (id, tenant_id, inquiry_id, occurred_at, cost_micro_yen) VALUES (?, ?, ?, ?, ?)',
          [deps.newId(), deps.tenantId, deps.inquiryId, endedAt, costMicroYen],
        );
    },
    async isAiSpendLimitReached() {
      const { fromIso, toIso } = japanCalendarMonth(deps.clock());
      const tenant = await deps.sql.first<{ ai_monthly_limit_yen: number }>(
        'SELECT ai_monthly_limit_yen FROM tenants WHERE id = ?',
        [deps.tenantId],
      );
      if (tenant === null) return true;
      const spent = await sumStoredAiCostMicroYen(deps.sql, deps.tenantId, fromIso, toIso);
      return spent >= tenant.ai_monthly_limit_yen * 1000000;
    },
    recordAiCost(costMicroYen) {
      return deps.sql.run(
        'INSERT INTO ai_usage_records (id, tenant_id, inquiry_id, occurred_at, cost_micro_yen) VALUES (?, ?, ?, ?, ?)',
        [deps.newId(), deps.tenantId, deps.inquiryId, deps.clock(), costMicroYen],
      );
    },
  };
};
