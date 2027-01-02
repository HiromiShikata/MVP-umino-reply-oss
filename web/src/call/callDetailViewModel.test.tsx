import { describe, expect, it } from 'vitest';
import type { CallSummary } from '../../../src/contract/v1/dto';
import { buildCallDetailViewModel, formatOffset } from './domain/callDetailViewModel';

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

describe('formatOffset', () => {
  it.each([
    { offsetMs: 0, expected: '00:00' },
    { offsetMs: 4999, expected: '00:04' },
    { offsetMs: 65000, expected: '01:05' },
  ])('formats $offsetMs ms as $expected', ({ offsetMs, expected }) => {
    expect(formatOffset(offsetMs)).toBe(expected);
  });
});

describe('buildCallDetailViewModel', () => {
  it('shows each consent as given or not given and marks AI and visitor lines apart', () => {
    const view = buildCallDetailViewModel({
      tenantId: 'tenant-sample-kobo',
      call: call({ recordingConsent: false, transcriptConsent: true }),
      segments: [
        { startOffsetMs: 0, speaker: 'ai', text: 'ご用件をお聞かせください。' },
        { startOffsetMs: 2000, speaker: 'visitor', text: '打ち合わせの日時を教えてください' },
      ],
    });
    expect(view.recordingConsentLabel).toBe('同意なし');
    expect(view.transcriptConsentLabel).toBe('同意あり');
    expect(view.transcript.map(({ speaker }) => speaker)).toEqual(['ai', 'visitor']);
  });

  it("points the player and the download at the tenant's recording endpoint", () => {
    const view = buildCallDetailViewModel({ tenantId: 'tenant-sample-kobo', call: call({}), segments: [] });
    expect(view.recording).toMatchObject({
      playUrl: '/api/v1/tenants/tenant-sample-kobo/calls/inq-1/recording',
      downloadUrl: '/api/v1/tenants/tenant-sample-kobo/calls/inq-1/recording?download=1',
    });
  });

  it('builds a caption track that carries each transcript line with its speaker and timing', () => {
    const view = buildCallDetailViewModel({
      tenantId: 'tenant-sample-kobo',
      call: call({}),
      segments: [
        { startOffsetMs: 0, speaker: 'ai', text: 'ご用件をお聞かせください。' },
        { startOffsetMs: 4000, speaker: 'visitor', text: 'SESの契約は受けてもらえますか' },
      ],
    });
    const vtt = decodeURIComponent(view.recording?.captionsUrl.replace('data:text/vtt;charset=utf-8,', '') ?? '');
    expect(vtt).toBe(
      [
        'WEBVTT',
        '',
        '00:00:00.000 --> 00:00:04.000',
        'AI: ご用件をお聞かせください。',
        '',
        '00:00:04.000 --> 00:00:08.000',
        '来訪者: SESの契約は受けてもらえますか',
        '',
      ].join('\n'),
    );
  });

  it('offers no player when no recording was stored', () => {
    const view = buildCallDetailViewModel({
      tenantId: 'tenant-sample-kobo',
      call: call({ hasRecording: false, recordingConsent: false }),
      segments: [],
    });
    expect(view.recording).toBeNull();
    expect(view.recordingLabel).toBe('録音なし（同意なし）');
  });

  it('shows the transcript empty state when there are no segments', () => {
    const view = buildCallDetailViewModel({ tenantId: 'tenant-sample-kobo', call: call({}), segments: [] });
    expect(view).toMatchObject({ transcriptEmptyState: true, transcript: [] });
  });

  it.each([
    {
      name: 'labels visitor and AI turns with their offsets',
      segments: [
        { startOffsetMs: 0, speaker: 'ai' as const, text: 'ご用件をお聞かせください。' },
        { startOffsetMs: 4000, speaker: 'visitor' as const, text: 'SESの契約は受けてもらえますか' },
      ],
      expected: [
        { offsetLabel: '00:00', speakerLabel: 'AI', text: 'ご用件をお聞かせください。' },
        { offsetLabel: '00:04', speakerLabel: '来訪者', text: 'SESの契約は受けてもらえますか' },
      ],
    },
  ])('$name', ({ segments, expected }) => {
    const view = buildCallDetailViewModel({ tenantId: 'tenant-sample-kobo', call: call({}), segments });
    expect(view.transcript).toMatchObject(expected);
    expect(view.transcriptEmptyState).toBe(false);
  });

  it.each([
    { reason: 'outside_reception_hours' as const, expected: '営業時間外' },
    { reason: 'ungrounded_answer' as const, expected: '回答情報に根拠なし' },
    { reason: 'monthly_ai_usage_limit' as const, expected: '月間の利用上限' },
  ])('labels handoff reason $reason', ({ reason, expected }) => {
    const view = buildCallDetailViewModel({
      tenantId: 'tenant-sample-kobo',
      call: call({ status: 'handoff', handoffReason: reason, handoffContactPhone: null }),
      segments: [],
    });
    expect(view.handoffReasonLabel).toBe(expected);
    expect(view.contactPhoneLabel).toBe('未入力');
  });

  it('titles a call with no stored title and no handoff reason as 通話 only', () => {
    const view = buildCallDetailViewModel({
      tenantId: 'tenant-sample-kobo',
      call: call({ title: null, handoffReason: null }),
      segments: [],
    });
    expect(view.title).toBe('通話');
  });

  it.each([
    { name: 'answered call', status: 'answered' as const, expected: '回答済み' },
    { name: 'handoff call', status: 'handoff' as const, expected: '引き継ぎ中' },
  ])('labels the $name status with the list label $expected', ({ status, expected }) => {
    const view = buildCallDetailViewModel({
      tenantId: 'tenant-sample-kobo',
      call: call({ status, handoffReason: null }),
      segments: [],
    });
    expect(view.statusLabel).toBe(expected);
  });

  it('shows the captured contact phone number', () => {
    const view = buildCallDetailViewModel({
      tenantId: 'tenant-sample-kobo',
      call: call({ status: 'handoff', handoffReason: 'outside_reception_hours', handoffContactPhone: '09012345678' }),
      segments: [],
    });
    expect(view.contactPhoneLabel).toBe('09012345678');
  });
});

describe('buildCallDetailViewModel reception rows', () => {
  it.each([
    {
      name: 'shows no reception section when the call has no reception',
      reception: null,
      expected: null,
    },
    {
      name: 'shows the four captured items in order',
      reception: {
        purpose: '見積もりの依頼',
        companyName: 'Sample Company',
        personName: 'Sample Person',
        callbackPhoneNumber: '03-0000-0000',
      },
      expected: [
        { label: '用件', value: '見積もりの依頼' },
        { label: '会社名', value: 'Sample Company' },
        { label: 'お名前', value: 'Sample Person' },
        { label: '折り返し先の電話番号', value: '03-0000-0000' },
      ],
    },
    {
      name: 'marks an item the caller did not give as not entered',
      reception: { purpose: null, companyName: null, personName: null, callbackPhoneNumber: null },
      expected: [
        { label: '用件', value: '未入力' },
        { label: '会社名', value: '未入力' },
        { label: 'お名前', value: '未入力' },
        { label: '折り返し先の電話番号', value: '未入力' },
      ],
    },
  ])('$name', ({ reception, expected }) => {
    const view = buildCallDetailViewModel({ tenantId: 't', call: call({ reception }), segments: [] });
    expect(view.receptionRows).toEqual(expected);
  });
});
