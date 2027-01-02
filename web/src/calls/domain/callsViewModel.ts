import type { CallSummary } from '../../../../src/contract/v1/dto';

export interface CallsListRow {
  readonly inquiryId: string;
  readonly href: string;
  readonly startedLabel: string;
  readonly durationLabel: string;
  readonly title: string;
  readonly receptionLabel: string | null;
  readonly status: CallSummary['status'];
  readonly statusLabel: string;
  readonly recordingLabel: string;
  readonly transcriptLabel: string;
}

export interface CallsListViewModel {
  readonly emptyState: boolean;
  readonly countLabel: string;
  readonly totalDurationLabel: string;
  readonly rows: readonly CallsListRow[];
}

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

const twoDigits = (value: number): string => String(value).padStart(2, '0');

export const formatJstDateTime = (utcIso: string): string => {
  const jst = new Date(Date.parse(utcIso) + JST_OFFSET_MS);
  return `${twoDigits(jst.getUTCMonth() + 1)}/${twoDigits(jst.getUTCDate())} ${twoDigits(jst.getUTCHours())}:${twoDigits(jst.getUTCMinutes())}`;
};

export const formatDuration = (seconds: number): string =>
  seconds < 60 ? `${seconds}秒` : `${Math.floor(seconds / 60)}分${seconds % 60}秒`;

const handoffReasonLabels: Record<NonNullable<CallSummary['handoffReason']>, string> = {
  outside_reception_hours: '営業時間外',
  ungrounded_answer: '回答情報に根拠なし',
  monthly_ai_usage_limit: '月間の利用上限',
};

export const handoffReasonLabelOf = (call: Pick<CallSummary, 'handoffReason'>): string | null =>
  call.handoffReason === null ? null : handoffReasonLabels[call.handoffReason];

export const handoffReasonTextOf = (stored: string): string =>
  Object.entries(handoffReasonLabels).find(([code]) => code === stored)?.[1] ?? stored;

export const callTitleOf = (call: Pick<CallSummary, 'title' | 'handoffReason'>): string =>
  call.title ?? handoffReasonLabelOf(call) ?? '通話';

const statusLabels: Record<CallSummary['status'], string> = {
  answered: '回答済み',
  handoff: '引き継ぎ中',
};

export const recordingLabelOf = (call: Pick<CallSummary, 'hasRecording' | 'recordingConsent'>): string => {
  if (call.hasRecording) {
    return '録音あり';
  }
  return call.recordingConsent ? '録音なし' : '録音なし（同意なし）';
};

export const transcriptLabelOf = (call: Pick<CallSummary, 'transcriptConsent'>): string =>
  call.transcriptConsent ? '文字起こしあり' : '文字起こしなし';

export const receptionLabelOf = (call: Pick<CallSummary, 'reception'>): string | null =>
  call.reception === null
    ? null
    : `${call.reception.companyName ?? '会社名未入力'} · ${call.reception.purpose ?? '用件未入力'}`;

export const buildCallsListViewModel = (calls: readonly CallSummary[]): CallsListViewModel => {
  const totalSeconds = calls.reduce((sum, call) => sum + (call.durationSeconds ?? 0), 0);
  return {
    emptyState: calls.length === 0,
    countLabel: `${calls.length}件`,
    totalDurationLabel: `合計 ${formatDuration(totalSeconds)}`,
    rows: calls.map((call) => ({
      inquiryId: call.inquiryId,
      href: `/calls/${call.inquiryId}`,
      startedLabel: formatJstDateTime(call.startedAt),
      durationLabel: call.durationSeconds === null ? '—' : formatDuration(call.durationSeconds),
      title: callTitleOf(call),
      receptionLabel: receptionLabelOf(call),
      status: call.status,
      statusLabel: statusLabels[call.status],
      recordingLabel: recordingLabelOf(call),
      transcriptLabel: transcriptLabelOf(call),
    })),
  };
};
