import { describe, expect, it } from 'vitest';
import type { CallSummary } from '../../../src/contract/v1/dto';
import { buildCallsListViewModel, formatDuration, formatJstDateTime } from './domain/callsViewModel';

const call = (overrides: Partial<CallSummary>): CallSummary => ({
  inquiryId: 'inq-1',
  startedAt: '2026-12-28T01:20:00Z',
  endedAt: '2026-12-28T01:22:10Z',
  durationSeconds: 130,
  recordingConsent: true,
  transcriptConsent: true,
  title: 'SESの契約について',
  status: 'answered',
  handoffReason: null,
  handoffContactPhone: null,
  hasRecording: true,
  reception: null,
  ...overrides,
});

describe('formatJstDateTime', () => {
  it.each([
    { name: 'converts UTC to JST without a year', utc: '2026-12-28T01:20:00Z', expected: '12/28 10:20' },
    {
      name: 'shows a late UTC evening as the JST time of the same date',
      utc: '2026-12-28T11:55:00Z',
      expected: '12/28 20:55',
    },
    { name: 'zero-pads month, day, hour and minute', utc: '2026-12-27T20:05:00Z', expected: '12/28 05:05' },
    { name: 'rolls over the year boundary without a year', utc: '2026-12-31T20:30:00Z', expected: '01/01 05:30' },
  ])('$name', ({ utc, expected }) => {
    expect(formatJstDateTime(utc)).toBe(expected);
  });
});

describe('formatDuration', () => {
  it.each([
    { seconds: 0, expected: '0秒' },
    { seconds: 45, expected: '45秒' },
    { seconds: 59, expected: '59秒' },
    { seconds: 60, expected: '1分0秒' },
    { seconds: 70, expected: '1分10秒' },
    { seconds: 130, expected: '2分10秒' },
    { seconds: 600, expected: '10分0秒' },
  ])('formats $seconds seconds as $expected', ({ seconds, expected }) => {
    expect(formatDuration(seconds)).toBe(expected);
  });
});

describe('buildCallsListViewModel', () => {
  it('shows the empty state with no rows and no totals when there are no calls', () => {
    const view = buildCallsListViewModel([]);
    expect(view).toMatchObject({
      emptyState: true,
      rows: [],
      countLabel: '0件',
      totalDurationLabel: '合計 0秒',
    });
  });

  const totalCases: ReadonlyArray<{
    readonly name: string;
    readonly durations: readonly (number | null)[];
    readonly expected: string;
  }> = [
    { name: 'one call under a minute', durations: [45], expected: '合計 45秒' },
    { name: 'one call of 115 seconds', durations: [115], expected: '合計 1分55秒' },
    { name: 'calls summing to over a minute', durations: [45, 70], expected: '合計 1分55秒' },
    { name: 'an unknown duration counts as zero', durations: [null], expected: '合計 0秒' },
  ];

  it.each(totalCases)('totals $name as $expected', ({ durations, expected }) => {
    const view = buildCallsListViewModel(
      durations.map((durationSeconds, index) => call({ inquiryId: `inq-${index}`, durationSeconds })),
    );
    expect(view.totalDurationLabel).toBe(expected);
  });

  it.each([
    {
      name: 'answered call with both consents',
      input: call({}),
      expected: {
        recordingLabel: '録音あり',
        transcriptLabel: '文字起こしあり',
        statusLabel: '回答済み',
        title: 'SESの契約について',
      },
    },
    {
      name: 'handoff call with recording refused',
      input: call({
        status: 'handoff',
        handoffReason: 'ungrounded_answer',
        recordingConsent: false,
        transcriptConsent: false,
        hasRecording: false,
        reception: null,
        title: null,
        durationSeconds: null,
      }),
      expected: {
        recordingLabel: '録音なし（同意なし）',
        transcriptLabel: '文字起こしなし',
        statusLabel: '引き継ぎ中',
        title: '回答情報に根拠なし',
      },
    },
    {
      name: 'answered call with no subject and no handoff reason',
      input: call({ title: null }),
      expected: {
        title: '通話',
      },
    },
    {
      name: 'recording consent without recording file',
      input: call({ hasRecording: false }),
      expected: {
        recordingLabel: '録音なし',
        transcriptLabel: '文字起こしあり',
        statusLabel: '回答済み',
        title: 'SESの契約について',
      },
    },
  ])('labels a $name', ({ input, expected }) => {
    const row = buildCallsListViewModel([input]).rows[0];
    expect(row).toMatchObject(expected);
  });

  it('shows the start time of each row in JST without a year', () => {
    const view = buildCallsListViewModel([call({ startedAt: '2026-12-28T11:55:00Z' })]);
    expect(view.rows[0]?.startedLabel).toBe('12/28 20:55');
  });

  it('links each row to its call and sums known durations', () => {
    const view = buildCallsListViewModel([
      call({ inquiryId: 'inq-1', durationSeconds: 130 }),
      call({ inquiryId: 'inq-2', durationSeconds: 45 }),
      call({ inquiryId: 'inq-3', durationSeconds: null }),
    ]);
    expect(view.rows.map((row) => row.href)).toEqual(['/calls/inq-1', '/calls/inq-2', '/calls/inq-3']);
    expect(view.countLabel).toBe('3件');
    expect(view.totalDurationLabel).toBe('合計 2分55秒');
    expect(view.rows[2]?.durationLabel).toBe('—');
  });
});

describe('buildCallsListViewModel reception label', () => {
  it.each([
    { name: 'has no label without a reception', reception: null, expected: null },
    {
      name: 'joins the company name and the purpose',
      reception: {
        purpose: '見積もりの依頼',
        companyName: 'Sample Company',
        personName: null,
        callbackPhoneNumber: null,
      },
      expected: 'Sample Company · 見積もりの依頼',
    },
    {
      name: 'fills a missing company name and purpose',
      reception: { purpose: null, companyName: null, personName: null, callbackPhoneNumber: null },
      expected: '会社名未入力 · 用件未入力',
    },
  ])('$name', ({ reception, expected }) => {
    const [row] = buildCallsListViewModel([call({ reception })]).rows;
    expect(row?.receptionLabel).toBe(expected);
  });
});
