import type { CallSummary, CallTranscriptSegment } from '../../../../src/contract/v1/dto';
import {
  callTitleOf,
  formatJstDateTime,
  handoffReasonLabelOf,
  recordingLabelOf,
  transcriptLabelOf,
} from '../../calls/domain/callsViewModel';

export interface CallDetailTranscriptRow {
  readonly key: string;
  readonly offsetLabel: string;
  readonly speaker: 'ai' | 'visitor';
  readonly speakerLabel: string;
  readonly text: string;
}

export interface CallDetailViewModel {
  readonly inquiryId: string;
  readonly title: string;
  readonly metaLabel: string;
  readonly statusLabel: string;
  readonly statusTone: CallSummary['status'];
  readonly durationSeconds: number;
  readonly recording: { readonly playUrl: string; readonly downloadUrl: string; readonly captionsUrl: string } | null;
  readonly recordingLabel: string;
  readonly transcriptLabel: string;
  readonly transcriptEmptyState: boolean;
  readonly transcript: readonly CallDetailTranscriptRow[];
  readonly handoffReasonLabel: string | null;
  readonly contactPhoneLabel: string;
  readonly recordingConsentLabel: string;
  readonly transcriptConsentLabel: string;
  readonly receptionRows: readonly CallDetailReceptionRow[] | null;
}

export interface CallDetailReceptionRow {
  readonly label: string;
  readonly value: string;
}

const statusLabels: Record<CallSummary['status'], string> = { answered: '回答済み', handoff: '引き継ぎ中' };

const twoDigits = (value: number): string => String(value).padStart(2, '0');

export const formatOffset = (offsetMs: number): string => {
  const totalSeconds = Math.floor(offsetMs / 1000);
  return `${twoDigits(Math.floor(totalSeconds / 60))}:${twoDigits(totalSeconds % 60)}`;
};

const captionCueMs = 4000;

export const captionsDataUrl = (segments: readonly CallTranscriptSegment[]): string => {
  const cues = segments.map((segment, index) => {
    const start = segment.startOffsetMs;
    const next = segments[index + 1];
    const end = next === undefined ? start + captionCueMs : Math.max(next.startOffsetMs, start + 1);
    const speaker = segment.speaker === 'visitor' ? '来訪者' : 'AI';
    return `${formatVttTime(start)} --> ${formatVttTime(end)}\n${speaker}: ${segment.text}`;
  });
  const vtt = ['WEBVTT', '', ...cues.flatMap((cue) => [cue, ''])].join('\n');
  return `data:text/vtt;charset=utf-8,${encodeURIComponent(vtt)}`;
};

const formatVttTime = (offsetMs: number): string => {
  const hours = Math.floor(offsetMs / 3_600_000);
  const minutes = Math.floor((offsetMs % 3_600_000) / 60_000);
  const seconds = Math.floor((offsetMs % 60_000) / 1000);
  const millis = offsetMs % 1000;
  return `${twoDigits(hours)}:${twoDigits(minutes)}:${twoDigits(seconds)}.${String(millis).padStart(3, '0')}`;
};

export const buildCallDetailViewModel = (input: {
  readonly tenantId: string;
  readonly call: CallSummary;
  readonly segments: readonly CallTranscriptSegment[];
}): CallDetailViewModel => {
  const { call } = input;
  const base = `/api/v1/tenants/${input.tenantId}/calls/${call.inquiryId}/recording`;
  return {
    inquiryId: call.inquiryId,
    title: callTitleOf(call),
    metaLabel: formatJstDateTime(call.startedAt),
    statusLabel: statusLabels[call.status],
    statusTone: call.status,
    durationSeconds: call.durationSeconds ?? 0,
    recording: call.hasRecording
      ? { playUrl: base, downloadUrl: `${base}?download=1`, captionsUrl: captionsDataUrl(input.segments) }
      : null,
    recordingLabel: recordingLabelOf(call),
    transcriptLabel: transcriptLabelOf(call),
    transcriptEmptyState: input.segments.length === 0,
    transcript: input.segments.map((segment, index) => ({
      key: `${index}-${segment.startOffsetMs}`,
      offsetLabel: formatOffset(segment.startOffsetMs),
      speaker: segment.speaker === 'visitor' ? 'visitor' : 'ai',
      speakerLabel: segment.speaker === 'visitor' ? '来訪者' : 'AI',
      text: segment.text,
    })),
    handoffReasonLabel: handoffReasonLabelOf(call),
    contactPhoneLabel: call.handoffContactPhone ?? '未入力',
    recordingConsentLabel: call.recordingConsent ? '同意あり' : '同意なし',
    transcriptConsentLabel: call.transcriptConsent ? '同意あり' : '同意なし',
    receptionRows:
      call.reception === null
        ? null
        : [
            { label: '用件', value: call.reception.purpose ?? '未入力' },
            { label: '会社名', value: call.reception.companyName ?? '未入力' },
            { label: 'お名前', value: call.reception.personName ?? '未入力' },
            { label: '折り返し先の電話番号', value: call.reception.callbackPhoneNumber ?? '未入力' },
          ],
  };
};
