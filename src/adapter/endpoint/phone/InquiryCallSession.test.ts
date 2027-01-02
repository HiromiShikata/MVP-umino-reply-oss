import { describe, expect, it, vi } from 'vitest';
import { parseYesNo } from '../../../domain/policy/PhoneConsentQuestion';
import {
  askForQuestion,
  greeting,
  type HandoffReason,
  handoffSentence,
  InquiryCallSession,
  type InquiryCallStore,
  type RealtimeConnection,
} from './InquiryCallSession';
import { createTwilioMediaStreamSimulator } from './TwilioMediaStreamSimulator.test-support';

const outOfHoursGuidance = 'ただいま受付時間外です。';
const clockIso = '2026-12-29T03:00:00.000Z';
const firstQuestion = '通話内容を録音し、文字にして対応に利用してもよろしいでしょうか。';
const transcriptOnlyQuestion = '通話内容を文字にして対応に利用してもよろしいでしょうか。';
const yesReplies = [
  'はい',
  'はい。',
  'ええ',
  'うん',
  'お願いします',
  'はい、お願いします',
  'はい、大丈夫です',
  'いいです',
];
const noReplies = ['いいえ', 'いえ', 'いや', 'だめ', '結構です', '困ります', 'いいえ、結構です'];
const unclearReplies = [
  'ええと、どうでしょう',
  'うーん',
  'はいじゃない',
  'ええと',
  'わかりません',
  'ちょっと分からないです',
  'はい、でも待ってください',
  '',
];
const clearYesReplies = [
  'はい、いいですよ',
  'いいですよ',
  'もちろんです',
  'はい、もちろんです',
  'はい、よろしくお願いします',
  'よろしくお願いします',
  'はい、どうぞ',
  'どうぞ',
  'はい、構いません',
  '構いません',
  'はい、いいです',
  'はい、そうです',
  'はい！',
  ' はい ',
  'はい、お願いします。',
  'はい、お願いします！',
  'はい、大丈夫です。',
  'はい　お願いします',
  'はい、よろしくお願いします。',
  'はい、録音して大丈夫です',
  'はい、録音も文字起こしも大丈夫です',
  'はい、録音と文字起こしはお願いします',
  'ええ、録音を大丈夫です',
];
const unclearConsentReplies = [
  'いいえ、構いません',
  'もちろんじゃない',
  'はい、でも待ってください',
  'ええと、どうでしょう',
  'はいじゃない',
  'はい、でも待ってください',
];
const clearNoConsentReplies = ['いいえ', 'いえ', 'いや', 'だめ', '結構です', '困ります', 'いいえ、結構です'];

class RealtimeFake implements RealtimeConnection {
  readonly sent: Array<Record<string, unknown>> = [];
  closed = false;
  private readonly handlers: Array<(event: string) => void> = [];
  send(event: string): void {
    if (this.closed) throw new Error("Can't call WebSocket send() after close().");
    this.sent.push(JSON.parse(event) as Record<string, unknown>);
  }
  onEvent(handler: (event: string) => void): void {
    this.handlers.push(handler);
  }
  close(): void {
    this.closed = true;
  }
  emit(event: Record<string, unknown>): void {
    for (const handler of this.handlers) handler(JSON.stringify(event));
  }
  instructionsSent(): string[] {
    return this.sent
      .filter((event) => event.type === 'response.create')
      .map((event) => (event.response as { instructions?: string } | undefined)?.instructions ?? '')
      .map((instructions) => instructions.split('\n').at(-1) ?? '');
  }
}

class StoreFake implements InquiryCallStore {
  readonly consents: Array<[string, boolean]> = [];
  readonly segments: Array<{ speaker: string; text: string; startOffsetMs: number }> = [];
  readonly audio: string[] = [];
  readonly handoffs: HandoffReason[] = [];
  readonly contactPhones: string[] = [];
  readonly withdrawals: string[] = [];
  readonly ends: string[] = [];
  aiSpendLimitReached = false;
  recordedAiCosts: number[] = [];
  async recordConsent(type: 'recording' | 'transcript', granted: boolean): Promise<void> {
    this.consents.push([type, granted]);
  }
  async appendTranscriptSegment(segment: { speaker: 'visitor' | 'ai'; text: string; startOffsetMs: number }) {
    this.segments.push(segment);
  }
  recordReceivedAudio(): void {}

  appendRecordingAudio(payload: string): void {
    this.audio.push(payload);
  }
  async recordHandoff(reason: HandoffReason): Promise<void> {
    this.handoffs.push(reason);
  }
  async recordContactPhone(phone: string): Promise<void> {
    this.contactPhones.push(phone);
  }
  async withdrawCallContent(withdrawnAt: string): Promise<void> {
    this.withdrawals.push(withdrawnAt);
  }
  async endCall(endedAt: string): Promise<void> {
    this.ends.push(endedAt);
  }
  async isAiSpendLimitReached(): Promise<boolean> {
    return this.aiSpendLimitReached;
  }
  async recordAiCost(costMicroYen: number): Promise<void> {
    this.recordedAiCosts.push(costMicroYen);
  }
}

const settle = async () => {
  for (let index = 0; index < 5; index += 1) await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
};

const createSession = (overrides: { open?: boolean; spendLimitReached?: boolean; documents?: string[] } = {}) => {
  const realtime = new RealtimeFake();
  const store = new StoreFake();
  const reportAnswerFailure = vi.fn(async () => undefined);
  const session = new InquiryCallSession({
    realtime,
    store,
    clock: () => clockIso,
    isReceptionOpen: () => overrides.open ?? true,
    outOfHoursGuidance,
    publishedKnowledgeIds: overrides.documents ?? ['kd-published'],
    reportAnswerFailure,
  });
  const twilio = createTwilioMediaStreamSimulator();
  store.aiSpendLimitReached = overrides.spendLimitReached ?? false;
  return { session, realtime, store, twilio, reportAnswerFailure };
};

const utterance = (realtime: RealtimeFake, text: string) => {
  realtime.emit({ type: 'conversation.item.input_audio_transcription.completed', transcript: text });
};

const startCall = async (
  session: InquiryCallSession,
  realtime: RealtimeFake,
  twilio: ReturnType<typeof createTwilioMediaStreamSimulator>,
) => {
  await session.handleSocketMessage(twilio.start());
  realtime.emit({ type: 'response.done' });
  await settle();
};

type ConsentOutcome = 'YES' | 'REFUSAL' | 'UNCLEAR';
type ConsentReply = { answer: string; expected: ConsentOutcome };

const stageRReplyTable: ConsentReply[] = [
  ...[
    'はい',
    'ええ',
    'うん',
    'はい。',
    'ええ！',
    'うん？',
    'はい  ',
    ' ええ ',
    'は い',
    'は、い',
    'はいはい',
    'そうです',
    'お願いします',
    'お願いいたします',
    'いいです',
    '大丈夫です',
    '録音はいいです',
    'はい、録音はいいです',
    'はい、録音もいいです',
    'はい、録音して大丈夫です',
    'はい、録音も文字起こしも大丈夫です',
    'はい、録音と文字起こしはお願いします',
    'ええ、録音をお願いします',
    'うん、録音は大丈夫です',
    'はい！お願いします',
  ].map((answer) => ({ answer, expected: 'YES' as const })),
  ...[
    'いいえ',
    'いえ',
    'いや',
    'だめ',
    'ダメ',
    '駄目です',
    '嫌です',
    '遠慮します',
    '控えてください',
    'なしでお願いします',
    '不要です',
    'しないでください',
    'しません',
    'やめてください',
    '断ります',
    '困ります',
    '結構です',
    '必要ないです',
    '必要はないです',
    'いいえ結構です',
    'はい、録音はダメです',
    'はい、録音は控えてください',
    'はい、録音はなしでお願いします',
    'はい、録音は嫌です',
    'はい、録音は遠慮します',
    'はい、録音はしないでください',
    'はい、録音は無しでお願いします',
  ].map((answer) => ({ answer, expected: 'REFUSAL' as const })),
  ...[
    'はい、文字だけで',
    'はい、文字起こしだけで',
    'はい、文字だけお願いします',
    'ええ、文字起こしはいいです',
    'うん、文字でお願いします',
    '録音ではなく文字だけ',
    '文字起こしは大丈夫です',
    'はい、テキストだけで',
    '営業の話です',
    'ええと、どうでしょう',
    'わかりません',
    'ちょっと待ってください',
    'そうですね',
    'はいじゃない',
  ].map((answer) => ({ answer, expected: 'UNCLEAR' as const })),
];

const stageTReplyTable: ConsentReply[] = [
  ...[
    'はい',
    'ええ',
    'うん',
    'はい。',
    'ええ！',
    'うん？',
    'はい  ',
    ' ええ ',
    'は い',
    'は、い',
    'はいはい',
    'そうです',
    'お願いします',
    'お願いいたします',
    'いいです',
    '大丈夫です',
    '文字起こしはいいです',
    'はい、文字起こしはいいです',
    'はい、文字もお願いします',
    'はい、文字にして大丈夫です',
    'はい、文字起こしをお願いします',
    'ええ、文字をお願いします',
    'うん、文字は大丈夫です',
    'はい！お願いします',
  ].map((answer) => ({ answer, expected: 'YES' as const })),
  ...[
    'いいえ',
    'いえ',
    'いや',
    'だめ',
    'ダメ',
    '駄目です',
    '嫌です',
    '遠慮します',
    '控えてください',
    'なしでお願いします',
    '不要です',
    'しないでください',
    'しません',
    'やめてください',
    '断ります',
    '困ります',
    '結構です',
    '必要ないです',
    '必要はないです',
    'いいえ結構です',
    'はい、文字はダメです',
    'はい、文字起こしは控えてください',
    'はい、文字はなしでお願いします',
  ].map((answer) => ({ answer, expected: 'REFUSAL' as const })),
  ...[
    'はい、録音はいいです',
    'はい、録音だけで',
    'はい、録音をお願いします',
    'ええ、録音は大丈夫です',
    '録音して大丈夫です',
    'はい、音声だけで',
    '録音ではなく文字だけ',
    'ええと、どうでしょう',
    'わかりません',
    'ちょっと待ってください',
    'そうですね',
    'はいじゃない',
    '文字起こし以外は',
    '営業の話です',
    '録音も文字も',
  ].map((answer) => ({ answer, expected: 'UNCLEAR' as const })),
];

const expectedConsents = (stage: 'R' | 'T', expected: ConsentOutcome): Array<[string, boolean]> => {
  if (stage === 'R') {
    if (expected === 'YES')
      return [
        ['recording', true],
        ['transcript', true],
      ];
    if (expected === 'REFUSAL') return [['recording', false]];
    return [];
  }
  if (expected === 'YES')
    return [
      ['recording', false],
      ['transcript', true],
    ];
  return [['recording', false], ...(expected === 'REFUSAL' ? [['transcript', false] as [string, boolean]] : [])];
};

describe.each(stageRReplyTable)('Stage R consent reply table', ({ answer, expected }) => {
  it(`${answer} => ${expected}`, async () => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    utterance(realtime, answer);
    await settle();
    expect(store.consents).toEqual(expectedConsents('R', expected));
    expect(realtime.instructionsSent().at(-1)).toBe(
      expected === 'YES' ? askForQuestion : expected === 'REFUSAL' ? transcriptOnlyQuestion : firstQuestion,
    );
  });
});

describe.each(stageTReplyTable)('Stage T consent reply table', ({ answer, expected }) => {
  it(`${answer} => ${expected}`, async () => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    utterance(realtime, 'いいえ');
    await settle();
    realtime.emit({ type: 'response.done' });
    await settle();
    utterance(realtime, answer);
    await settle();
    expect(store.consents).toEqual(expectedConsents('T', expected));
    expect(realtime.instructionsSent().at(-1)).toBe(
      expected === 'YES' || expected === 'REFUSAL' ? askForQuestion : transcriptOnlyQuestion,
    );
  });
});

describe('parseYesNo', () => {
  it('returns true for every clear yes reply', () => {
    expect(yesReplies.map((text) => ({ text, result: parseYesNo(text) }))).toEqual(
      yesReplies.map((text) => ({ text, result: true })),
    );
  });

  it('returns false for every clear no reply', () => {
    expect(noReplies.map((text) => ({ text, result: parseYesNo(text) }))).toEqual(
      noReplies.map((text) => ({ text, result: false })),
    );
  });

  it('returns null for every unclear reply', () => {
    expect(unclearReplies.map((text) => ({ text, result: parseYesNo(text) }))).toEqual(
      unclearReplies.map((text) => ({ text, result: null })),
    );
  });

  it('returns true for every further clear yes reply', () => {
    expect(clearYesReplies.map((text) => ({ text, result: parseYesNo(text) }))).toEqual(
      clearYesReplies.map((text) => ({ text, result: true })),
    );
  });

  it('returns null for every further unclear consent reply', () => {
    expect(unclearConsentReplies.map((text) => ({ text, result: parseYesNo(text) }))).toEqual(
      unclearConsentReplies.map((text) => ({ text, result: null })),
    );
  });

  it('returns false for every further clear no consent reply', () => {
    expect(clearNoConsentReplies.map((text) => ({ text, result: parseYesNo(text) }))).toEqual(
      clearNoConsentReplies.map((text) => ({ text, result: false })),
    );
  });
});

describe('InquiryCallSession', () => {
  it('Stage R yes stores recording and transcript', async () => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    utterance(realtime, 'はい');
    await settle();
    await session.handleSocketMessage(twilio.media());
    utterance(realtime, 'ご用件です');
    await settle();
    realtime.emit({ type: 'response.output_audio_transcript.done', transcript: '承知しました。' });
    await settle();
    expect(store.consents).toEqual([
      ['recording', true],
      ['transcript', true],
    ]);
    expect(store.audio).toHaveLength(1);
    expect(store.segments.map(({ speaker, text }) => ({ speaker, text }))).toEqual([
      { speaker: 'visitor', text: 'ご用件です' },
      { speaker: 'ai', text: '承知しました。' },
    ]);
  });

  it('Stage R refusal asks transcript next, and Stage T yes stores transcript only', async () => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    utterance(realtime, 'はい、録音はダメです');
    await settle();
    realtime.emit({ type: 'response.done' });
    await settle();
    expect(realtime.instructionsSent().at(-1)).toBe(transcriptOnlyQuestion);
    utterance(realtime, 'はい');
    await settle();
    await session.handleSocketMessage(twilio.media());
    utterance(realtime, 'ご用件です');
    await settle();
    realtime.emit({ type: 'response.output_audio_transcript.done', transcript: '承知しました。' });
    await settle();
    expect(store.consents).toEqual([
      ['recording', false],
      ['transcript', true],
    ]);
    expect(store.audio).toEqual([]);
    expect(store.segments.map(({ speaker, text }) => ({ speaker, text }))).toEqual([
      { speaker: 'visitor', text: 'ご用件です' },
      { speaker: 'ai', text: '承知しました。' },
    ]);
  });

  it('Stage T refusal stores neither audio nor transcript', async () => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    utterance(realtime, 'いいえ');
    await settle();
    realtime.emit({ type: 'response.done' });
    await settle();
    utterance(realtime, 'いいえ');
    await settle();
    await session.handleSocketMessage(twilio.media());
    utterance(realtime, 'ご用件です');
    await settle();
    expect(store.consents).toEqual([
      ['recording', false],
      ['transcript', false],
    ]);
    expect(store.audio).toEqual([]);
    expect(store.segments).toEqual([]);
  });

  it('Stage T double topic repeats the transcript question until a later clear yes', async () => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    utterance(realtime, 'いいえ');
    await settle();
    realtime.emit({ type: 'response.done' });
    await settle();
    utterance(realtime, 'はい、録音はいいです');
    await settle();
    expect(store.consents).toEqual([['recording', false]]);
    expect(realtime.instructionsSent().at(-1)).toBe(transcriptOnlyQuestion);
    utterance(realtime, 'はい');
    await settle();
    expect(store.consents).toEqual([
      ['recording', false],
      ['transcript', true],
    ]);
  });

  it('treats an unclear third reply as not consented and continues without storing', async () => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    utterance(realtime, 'わかりません');
    await settle();
    realtime.emit({ type: 'response.done' });
    await settle();
    utterance(realtime, 'ちょっと待ってください');
    await settle();
    realtime.emit({ type: 'response.done' });
    await settle();
    utterance(realtime, 'ええと、どうでしょう');
    await settle();
    expect(store.consents).toEqual([['recording', false]]);
    expect(realtime.instructionsSent().filter((text) => text === firstQuestion)).toHaveLength(2);
    expect(realtime.instructionsSent().at(-1)).toBe(transcriptOnlyQuestion);
    utterance(realtime, 'ご用件です');
    await settle();
    expect(store.audio).toEqual([]);
    expect(store.segments).toEqual([]);
  });

  it.each(['いいです', '大丈夫です'])('accepts standalone %s in Stage R and Stage T', async (answer) => {
    const first = createSession();
    await startCall(first.session, first.realtime, first.twilio);
    utterance(first.realtime, answer);
    await settle();
    expect(first.store.consents).toEqual([
      ['recording', true],
      ['transcript', true],
    ]);

    const second = createSession();
    await startCall(second.session, second.realtime, second.twilio);
    utterance(second.realtime, 'いいえ');
    await settle();
    second.realtime.emit({ type: 'response.done' });
    await settle();
    utterance(second.realtime, answer);
    await settle();
    expect(second.store.consents).toEqual([
      ['recording', false],
      ['transcript', true],
    ]);
  });

  it('greets, then asks for recording and transcript consent as the first question when the line is open', async () => {
    const { session, realtime, twilio } = createSession();
    await startCall(session, realtime, twilio);
    expect(realtime.instructionsSent()).toEqual([
      `${greeting}通話内容を録音し、文字にして対応に利用してもよろしいでしょうか。`,
    ]);
  });

  it('answers outside reception hours with the guidance and a handoff, and stores the handoff reason', async () => {
    const { session, realtime, store, twilio } = createSession({ open: false });
    await startCall(session, realtime, twilio);
    await settle();
    expect(realtime.instructionsSent()).toEqual([`${outOfHoursGuidance}${handoffSentence}`]);
    expect(store.handoffs).toEqual(['outside_reception_hours']);
  });

  it('asks for transcript consent only after recording is refused', async () => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    utterance(realtime, 'いいえ');
    await settle();
    expect(store.consents).toEqual([['recording', false]]);
    expect(realtime.instructionsSent().at(-1)).toBe(transcriptOnlyQuestion);
  });

  it('asks the same first question again when the answer is unclear, then treats はい as agreement', async () => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    utterance(realtime, 'ええと、どうでしょう');
    await settle();
    expect(store.consents).toEqual([]);
    expect(store.segments).toEqual([]);
    expect(realtime.instructionsSent()).toEqual([`${greeting}${firstQuestion}`, firstQuestion]);
    realtime.emit({ type: 'response.done' });
    await settle();
    utterance(realtime, 'はい');
    await settle();
    expect(store.consents).toEqual([
      ['recording', true],
      ['transcript', true],
    ]);
    expect(realtime.instructionsSent().at(-1)).toBe(askForQuestion);
  });

  it('repeats the transcript question for an unclear answer, then accepts a later yes', async () => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    utterance(realtime, 'いいえ');
    await settle();
    realtime.emit({ type: 'response.done' });
    await settle();
    utterance(realtime, 'うーん');
    await settle();
    expect(store.consents).toEqual([['recording', false]]);
    expect(store.segments).toEqual([]);
    expect(realtime.instructionsSent()).toEqual([
      `${greeting}${firstQuestion}`,
      transcriptOnlyQuestion,
      transcriptOnlyQuestion,
    ]);
    realtime.emit({ type: 'response.done' });
    await settle();
    utterance(realtime, 'はい');
    await settle();
    expect(store.consents).toEqual([
      ['recording', false],
      ['transcript', true],
    ]);
  });

  it('stores both consents for every clear yes to the first question', async () => {
    const results: unknown[] = [];
    for (const answer of yesReplies) {
      const { session, realtime, store, twilio } = createSession();
      await startCall(session, realtime, twilio);
      utterance(realtime, answer);
      await settle();
      results.push({ answer, consents: store.consents, instructions: realtime.instructionsSent() });
    }
    expect(results).toEqual(
      yesReplies.map((answer) => ({
        answer,
        consents: [
          ['recording', true],
          ['transcript', true],
        ],
        instructions: [`${greeting}${firstQuestion}`, askForQuestion],
      })),
    );
  });

  it('stores both consents for every further clear yes to the first question', async () => {
    const results: unknown[] = [];
    for (const answer of clearYesReplies) {
      const { session, realtime, store, twilio } = createSession();
      await startCall(session, realtime, twilio);
      utterance(realtime, answer);
      await settle();
      results.push({ answer, consents: store.consents, instructions: realtime.instructionsSent() });
    }
    expect(results).toEqual(
      clearYesReplies.map((answer) => ({
        answer,
        consents: [
          ['recording', true],
          ['transcript', true],
        ],
        instructions: [`${greeting}${firstQuestion}`, askForQuestion],
      })),
    );
  });

  it('stores transcript consent for every further clear yes to the transcript question', async () => {
    const results: unknown[] = [];
    for (const answer of clearYesReplies) {
      const { session, realtime, store, twilio } = createSession();
      await startCall(session, realtime, twilio);
      utterance(realtime, 'いいえ');
      await settle();
      utterance(realtime, answer);
      await settle();
      results.push({ answer, consents: store.consents });
    }
    expect(results).toEqual(
      clearYesReplies.map((answer) => ({
        answer,
        consents: [
          ['recording', false],
          ['transcript', true],
        ],
      })),
    );
  });

  it('repeats the first question and stores nothing for every further unclear consent reply', async () => {
    const results: unknown[] = [];
    for (const answer of unclearConsentReplies) {
      const { session, realtime, store, twilio } = createSession();
      await startCall(session, realtime, twilio);
      utterance(realtime, answer);
      await settle();
      results.push({
        answer,
        consents: store.consents,
        segments: store.segments,
        instructions: realtime.instructionsSent(),
      });
    }
    expect(results).toEqual(
      unclearConsentReplies.map((answer) => ({
        answer,
        consents: [],
        segments: [],
        instructions: [`${greeting}${firstQuestion}`, firstQuestion],
      })),
    );
  });

  it('stores recording refusal and asks the transcript question for every clear no to the first question', async () => {
    const results: unknown[] = [];
    for (const answer of noReplies) {
      const { session, realtime, store, twilio } = createSession();
      await startCall(session, realtime, twilio);
      utterance(realtime, answer);
      await settle();
      results.push({ answer, consents: store.consents, instructions: realtime.instructionsSent() });
    }
    expect(results).toEqual(
      noReplies.map((answer) => ({
        answer,
        consents: [['recording', false]],
        instructions: [`${greeting}${firstQuestion}`, transcriptOnlyQuestion],
      })),
    );
  });

  it.each([
    {
      name: 'refuses recording with additional wording',
      answers: ['いいえ、録音は嫌です'],
      consents: [['recording', false]],
      instructions: [`${greeting}${firstQuestion}`, transcriptOnlyQuestion],
    },
    {
      name: 'refuses recording and transcript with additional wording',
      answers: ['いいえ、文字も困ります', 'いいえ、文字も困ります'],
      consents: [
        ['recording', false],
        ['transcript', false],
      ],
      instructions: [`${greeting}${firstQuestion}`, transcriptOnlyQuestion],
    },
    {
      name: 'refuses recording with a request not to record',
      answers: ['いえ、録音しないでください'],
      consents: [['recording', false]],
      instructions: [`${greeting}${firstQuestion}`, transcriptOnlyQuestion],
    },
    {
      name: 'treats an affirmative followed by refusal as refusal',
      answers: ['はい、録音は嫌です'],
      consents: [['recording', false]],
      instructions: [`${greeting}${firstQuestion}`, transcriptOnlyQuestion],
    },
  ])('$name', async ({ answers, consents, instructions }) => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    for (const answer of answers) {
      utterance(realtime, answer);
      await settle();
    }
    expect(store.consents).toEqual(consents);
    expect(store.segments).toEqual([]);
    expect(store.audio).toEqual([]);
    expect(realtime.instructionsSent()).toEqual(instructions);
  });

  it.each([
    {
      name: 'records both consents for はい、録音して大丈夫です',
      answer: 'はい、録音して大丈夫です',
      consents: [
        ['recording', true],
        ['transcript', true],
      ],
      instructions: [`${greeting}${firstQuestion}`, askForQuestion],
    },
    {
      name: 'records both consents for はい、お願いいたします',
      answer: 'はい、お願いいたします',
      consents: [
        ['recording', true],
        ['transcript', true],
      ],
      instructions: [`${greeting}${firstQuestion}`, askForQuestion],
    },
    {
      name: 'repeats the first question for はい、分かりました, which is not a clear yes to recording',
      answer: 'はい、分かりました',
      consents: [],
      instructions: [`${greeting}${firstQuestion}`, firstQuestion],
    },
    {
      name: 'asks the transcript question for はい、録音は嫌です',
      answer: 'はい、録音は嫌です',
      consents: [['recording', false]],
      instructions: [`${greeting}${firstQuestion}`, transcriptOnlyQuestion],
    },
    {
      name: 'asks the transcript question for はい、でも録音はしないでください',
      answer: 'はい、でも録音はしないでください',
      consents: [['recording', false]],
      instructions: [`${greeting}${firstQuestion}`, transcriptOnlyQuestion],
    },
    {
      name: 'asks the transcript question for はい、録音は控えてください',
      answer: 'はい、録音は控えてください',
      consents: [['recording', false]],
      instructions: [`${greeting}${firstQuestion}`, transcriptOnlyQuestion],
    },
    {
      name: 'repeats the first question for はい、文字だけで',
      answer: 'はい、文字だけで',
      consents: [],
      instructions: [`${greeting}${firstQuestion}`, firstQuestion],
    },
    {
      name: 'asks the transcript question for はい、録音はなしでお願いします',
      answer: 'はい、録音はなしでお願いします',
      consents: [['recording', false]],
      instructions: [`${greeting}${firstQuestion}`, transcriptOnlyQuestion],
    },
    {
      name: 'asks the transcript question for はい、録音はダメです',
      answer: 'はい、録音はダメです',
      consents: [['recording', false]],
      instructions: [`${greeting}${firstQuestion}`, transcriptOnlyQuestion],
    },
  ])('$name', async ({ answer, consents, instructions }) => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    utterance(realtime, answer);
    await settle();
    expect(store.consents).toEqual(consents);
    expect(store.segments).toEqual([]);
    expect(store.audio).toEqual([]);
    expect(realtime.instructionsSent()).toEqual(instructions);
  });

  it('repeats the first question and stores nothing for every unclear reply to the first question', async () => {
    const results: unknown[] = [];
    for (const answer of unclearReplies) {
      const { session, realtime, store, twilio } = createSession();
      await startCall(session, realtime, twilio);
      utterance(realtime, answer);
      await settle();
      results.push({
        answer,
        consents: store.consents,
        segments: store.segments,
        instructions: realtime.instructionsSent(),
      });
    }
    expect(results).toEqual(
      unclearReplies.map((answer) => ({
        answer,
        consents: [],
        segments: [],
        instructions: [`${greeting}${firstQuestion}`, firstQuestion],
      })),
    );
  });

  it.each([
    {
      name: 'agrees to the first question',
      answers: ['はい'],
      consents: [
        ['recording', true],
        ['transcript', true],
      ],
      questions: [`${greeting}${firstQuestion}`, askForQuestion],
    },
    {
      name: 'refuses the first question and agrees to the transcript-only question',
      answers: ['いいえ', 'はい'],
      consents: [
        ['recording', false],
        ['transcript', true],
      ],
      questions: [`${greeting}${firstQuestion}`, transcriptOnlyQuestion],
    },
    {
      name: 'refuses both questions',
      answers: ['いいえ', 'いいえ'],
      consents: [
        ['recording', false],
        ['transcript', false],
      ],
      questions: [`${greeting}${firstQuestion}`, transcriptOnlyQuestion],
    },
  ])('$name', async ({ answers, consents, questions }) => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    for (const answer of answers) {
      utterance(realtime, answer);
      await settle();
    }
    expect(store.consents).toEqual(consents);
    expect(realtime.instructionsSent().slice(0, questions.length)).toEqual(questions);
  });

  it('ignores tenant question texts and asks the fixed first and transcript questions', async () => {
    const realtime = new RealtimeFake();
    const store = new StoreFake();
    const session = new InquiryCallSession({
      realtime,
      store,
      reportAnswerFailure: vi.fn(async () => undefined),
      clock: () => clockIso,
      isReceptionOpen: () => true,
      outOfHoursGuidance,
      publishedKnowledgeIds: ['kd-published'],
      texts: {
        greeting,
      },
    });
    const twilio = createTwilioMediaStreamSimulator();
    await startCall(session, realtime, twilio);
    expect(realtime.instructionsSent()).toEqual([`${greeting}${firstQuestion}`]);
    utterance(realtime, 'いいえ');
    await settle();
    expect(store.consents).toEqual([['recording', false]]);
    expect(realtime.instructionsSent().at(-1)).toBe(transcriptOnlyQuestion);
  });

  it('with both refused, stores no transcript and buffers no audio', async () => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    utterance(realtime, 'いいえ');
    await settle();
    utterance(realtime, 'いいえ');
    await settle();
    await session.handleSocketMessage(twilio.media());
    utterance(realtime, '営業電話はかかってきますか');
    await settle();
    await session.handleSocketMessage(twilio.stop());
    realtime.emit({ type: 'response.done' });
    await settle();
    expect(store.consents).toEqual([
      ['recording', false],
      ['transcript', false],
    ]);
    expect(store.segments).toEqual([]);
    expect(store.audio).toEqual([]);
    expect(store.ends).toHaveLength(1);
  });

  it('agreement stores recording and transcript consent, buffers the inbound audio and stores both transcript sides', async () => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    utterance(realtime, 'はい');
    await settle();
    expect(store.consents).toEqual([
      ['recording', true],
      ['transcript', true],
    ]);
    expect(realtime.instructionsSent()).toEqual([`${greeting}${firstQuestion}`, askForQuestion]);
    await session.handleSocketMessage(twilio.media());
    utterance(realtime, '営業電話はかかってきますか');
    await settle();
    realtime.emit({ type: 'response.output_audio_transcript.done', transcript: 'かかってきません。' });
    await settle();
    expect(store.audio).toHaveLength(1);
    expect(store.segments.map(({ speaker, text }) => ({ speaker, text }))).toEqual([
      { speaker: 'visitor', text: '営業電話はかかってきますか' },
      { speaker: 'ai', text: 'かかってきません。' },
    ]);
  });

  it('with transcript consent only, stores both sides of the conversation with offsets and no audio', async () => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    utterance(realtime, 'いいえ');
    await settle();
    utterance(realtime, 'はい');
    await settle();
    utterance(realtime, '営業電話はかかってきますか');
    await settle();
    realtime.emit({ type: 'response.output_audio_transcript.done', transcript: 'かかってきません。' });
    await settle();
    await session.handleSocketMessage(twilio.media());
    expect(store.audio).toEqual([]);
    expect(store.segments).toEqual([
      { speaker: 'visitor', text: '営業電話はかかってきますか', startOffsetMs: 0 },
      { speaker: 'ai', text: 'かかってきません。', startOffsetMs: 0 },
    ]);
  });

  it('does not store the AI line that asks for consent', async () => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    realtime.emit({ type: 'response.output_audio_transcript.done', transcript: firstQuestion });
    await settle();
    expect(store.segments).toEqual([]);
  });

  it('answers from a published document and does not hand off', async () => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    utterance(realtime, 'はい');
    await settle();
    utterance(realtime, '営業電話はかかってきますか');
    await settle();
    realtime.emit({
      type: 'response.function_call_arguments.done',
      name: 'answer_grounding',
      arguments: JSON.stringify({ isQuestion: true, knowledgeDocumentId: 'kd-published' }),
    });
    await settle();
    expect(store.handoffs).toEqual([]);
    expect(store.recordedAiCosts).toEqual([]);
  });

  it.each([
    { name: 'a document id that is not published', args: { isQuestion: true, knowledgeDocumentId: 'kd-draft' } },
    { name: 'no document', args: { isQuestion: true, knowledgeDocumentId: null } },
  ])('cancels the answer and hands off when grounding is $name', async ({ args }) => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    utterance(realtime, 'はい');
    await settle();
    utterance(realtime, '来月の打ち合わせ可能な日時を教えてください');
    await settle();
    realtime.emit({ type: 'response.done' });
    await settle();
    realtime.emit({
      type: 'response.function_call_arguments.done',
      name: 'answer_grounding',
      arguments: JSON.stringify(args),
    });
    await settle();
    realtime.emit({ type: 'response.done' });
    await settle();
    expect(realtime.sent.some((event) => event.type === 'response.cancel')).toBe(false);
    expect(store.handoffs).toEqual(['ungrounded_answer']);
    expect(realtime.instructionsSent().at(-1)).toBe(handoffSentence);
  });

  it('neither answers nor hands off a remark that is not a question', async () => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    utterance(realtime, 'はい');
    await settle();
    utterance(realtime, 'ありがとうございます');
    await settle();
    realtime.emit({
      type: 'response.function_call_arguments.done',
      name: 'answer_grounding',
      arguments: JSON.stringify({ isQuestion: false, knowledgeDocumentId: null }),
    });
    await settle();
    expect(store.handoffs).toEqual([]);
    expect(realtime.sent.some((event) => event.type === 'response.cancel')).toBe(false);
  });

  it('hands off without an AI answer once the monthly AI spend limit is reached', async () => {
    const { session, realtime, store, twilio } = createSession({ spendLimitReached: true });
    await startCall(session, realtime, twilio);
    utterance(realtime, 'はい');
    await settle();
    utterance(realtime, '営業電話はかかってきますか');
    await settle();
    realtime.emit({ type: 'response.done' });
    await settle();
    expect(store.handoffs).toEqual(['monthly_ai_usage_limit']);
    expect(store.recordedAiCosts).toEqual([]);
  });

  it("clears the caller's audio when the caller interrupts, and forwards AI audio to the caller", async () => {
    const { session, realtime, twilio } = createSession();
    await startCall(session, realtime, twilio);
    realtime.emit({ type: 'response.output_audio.delta', delta: 'QUJD' });
    const forwarded = await session.handleSocketMessage(twilio.media());
    expect(forwarded.map((message) => JSON.parse(message) as { event: string })).toEqual([
      { event: 'media', streamSid: 'MZ123', media: { payload: 'QUJD' } },
    ]);
    realtime.emit({ type: 'input_audio_buffer.speech_started' });
    const cleared = await session.handleSocketMessage(twilio.media());
    expect(cleared.map((message) => (JSON.parse(message) as { event: string }).event)).toEqual(['clear']);
  });

  it('withdraws content on DTMF 9 and stores nothing afterwards', async () => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    utterance(realtime, 'はい');
    await settle();
    await session.handleSocketMessage(twilio.media());
    utterance(realtime, '質問です');
    await settle();
    const audioBeforeWithdrawal = store.audio.length;
    const segmentsBeforeWithdrawal = store.segments.length;
    await session.handleSocketMessage(twilio.dtmf('9'));
    expect(store.withdrawals).toHaveLength(1);
    await session.handleSocketMessage(twilio.media());
    utterance(realtime, '質問です');
    await settle();
    expect(store.audio).toHaveLength(audioBeforeWithdrawal);
    expect(store.segments).toHaveLength(segmentsBeforeWithdrawal);
  });

  it('handles events in arrival order even when the store is slow', async () => {
    const { session, realtime, store, twilio } = createSession();
    const slowRecordConsent = store.recordConsent.bind(store);
    store.recordConsent = async (type, granted) => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return slowRecordConsent(type, granted);
    };
    await startCall(session, realtime, twilio);
    utterance(realtime, 'いいえ');
    utterance(realtime, 'はい');
    await new Promise((resolve) => setTimeout(resolve, 80));
    realtime.emit({ type: 'response.done' });
    await settle();
    await session.handleSocketMessage(twilio.stop());
    expect(store.consents).toEqual([
      ['recording', false],
      ['transcript', true],
    ]);
    expect(realtime.instructionsSent().at(-1)).toBe(askForQuestion);
  });

  it('ends the call once on stop', async () => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    await session.handleSocketMessage(twilio.stop());
    expect(store.ends).toHaveLength(1);
    expect(realtime.closed).toBe(true);
  });

  it("records the ungrounded handoff when the caller hangs up before the model's grounding result", async () => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    utterance(realtime, 'はい');
    await settle();
    utterance(realtime, '来月の打ち合わせ可能な日時を教えてください');
    await settle();
    await session.handleSocketMessage(twilio.stop());
    realtime.emit({
      type: 'response.function_call_arguments.done',
      name: 'answer_grounding',
      arguments: JSON.stringify({ isQuestion: true, knowledgeDocumentId: null }),
    });
    await settle();
    expect(store.handoffs).toEqual(['ungrounded_answer']);
    expect(store.ends).toHaveLength(1);
  });

  it('wraps fixed speech in literal instructions and uses the grounding tool choice for caller questions', async () => {
    const { session, realtime, twilio } = createSession();
    await startCall(session, realtime, twilio);
    const greetingEvent = realtime.sent.find((event) => event.type === 'response.create');
    expect(greetingEvent).toEqual({
      type: 'response.create',
      response: {
        instructions: `次の文を一字も変えずに、そのまま読み上げてください。ほかには何も言わないでください。\n${greeting}${firstQuestion}`,
        tool_choice: 'none',
      },
    });
    utterance(realtime, 'はい');
    await settle();
    const questionEvent = realtime.sent.at(-1);
    expect(questionEvent).toEqual({
      type: 'response.create',
      response: {
        instructions: `次の文を一字も変えずに、そのまま読み上げてください。ほかには何も言わないでください。\n${askForQuestion}`,
        tool_choice: 'none',
      },
    });
    utterance(realtime, '営業時間を教えてください');
    await settle();
    realtime.emit({ type: 'response.done' });
    await settle();
    expect(realtime.sent.at(-1)).toEqual({
      type: 'response.create',
      response: { tool_choice: { type: 'function', name: 'answer_grounding' } },
    });
  });

  it('holds response creation until each response.done and releases it in order', async () => {
    const { session, realtime, twilio } = createSession();
    await session.handleSocketMessage(twilio.start());
    utterance(realtime, 'はい');
    await settle();
    expect(realtime.sent.filter((event) => event.type === 'response.create')).toHaveLength(1);
    realtime.emit({ type: 'response.done' });
    await settle();
    expect(realtime.sent.filter((event) => event.type === 'response.create')).toHaveLength(2);
  });

  it('logs realtime errors and retries a consent question after transcription failure', async () => {
    const { session, realtime, twilio, reportAnswerFailure } = createSession();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      await session.handleSocketMessage(twilio.start());
      realtime.emit({ type: 'response.done' });
      realtime.emit({ type: 'error', error: { code: 'bad_request' } });
      realtime.emit({ type: 'conversation.item.input_audio_transcription.failed', error: { code: 'failed' } });
      await settle();
      expect(errorSpy).toHaveBeenCalledTimes(2);
      expect(reportAnswerFailure).toHaveBeenCalledTimes(2);
      expect(realtime.instructionsSent().at(-1)).toBe(firstQuestion);
    } finally {
      errorSpy.mockRestore();
    }
  });

  it.each([
    { type: 'error' },
    { type: 'conversation.item.input_audio_transcription.failed' },
    { type: 'response.done', response: { status: 'failed' } },
  ])('reports each AI failure event once', async (event) => {
    const { session, realtime, twilio, reportAnswerFailure } = createSession();
    await session.handleSocketMessage(twilio.start());
    realtime.emit(event);
    await settle();
    expect(reportAnswerFailure).toHaveBeenCalledTimes(1);
  });

  it('records a contact phone number given after a handoff', async () => {
    const { session, realtime, store, twilio } = createSession({ open: false });
    await startCall(session, realtime, twilio);
    await settle();
    utterance(realtime, '０９０-１２３４-５６７８です');
    await settle();
    expect(store.contactPhones).toEqual(['09012345678']);
  });
});

describe('InquiryCallSession AI usage accounting', () => {
  it.each([
    {
      name: 'completed',
      response: { usage: { input_token_details: { text_tokens: 2 }, output_token_details: { audio_tokens: 3 } } },
    },
    {
      name: 'cancelled',
      response: {
        status: 'cancelled',
        usage: { input_token_details: { audio_tokens: 4 }, output_token_details: { text_tokens: 5 } },
      },
    },
  ])('records the cost from a $name response.done event', async ({ response }) => {
    const { session, realtime, store, twilio } = createSession();
    await session.handleSocketMessage(twilio.start());
    realtime.emit({ type: 'response.done', response });
    await settle();
    expect(store.recordedAiCosts).toEqual([response.status === 'cancelled' ? 4 * 4800 + 5 * 3600 : 2 * 600 + 3 * 9600]);
  });
});

const replyToEach = async (realtime: RealtimeFake, replies: string[]) => {
  for (const reply of replies) {
    utterance(realtime, reply);
    await settle();
    realtime.emit({ type: 'response.done' });
    await settle();
  }
};

describe('consent question ask limit', () => {
  it('grants the question when the caller says yes on the 2nd or 3rd reply', async () => {
    const recordingThenYesOn2nd = ['うーん', 'はい'];
    const recordingThenYesOn3rd = ['うーん', 'ええと', 'はい'];
    const transcriptThenYesOn2nd = ['いいえ', 'うーん', 'はい'];
    const transcriptThenYesOn3rd = ['いいえ', 'うーん', 'ええと', 'はい'];
    const cases = [
      {
        name: 'recording question, yes on the 2nd reply',
        replies: recordingThenYesOn2nd,
        consents: [
          ['recording', true],
          ['transcript', true],
        ],
        instructions: [`${greeting}${firstQuestion}`, firstQuestion, askForQuestion],
      },
      {
        name: 'recording question, yes on the 3rd reply',
        replies: recordingThenYesOn3rd,
        consents: [
          ['recording', true],
          ['transcript', true],
        ],
        instructions: [`${greeting}${firstQuestion}`, firstQuestion, firstQuestion, askForQuestion],
      },
      {
        name: 'transcript question, yes on the 2nd reply',
        replies: transcriptThenYesOn2nd,
        consents: [
          ['recording', false],
          ['transcript', true],
        ],
        instructions: [`${greeting}${firstQuestion}`, transcriptOnlyQuestion, transcriptOnlyQuestion, askForQuestion],
      },
      {
        name: 'transcript question, yes on the 3rd reply',
        replies: transcriptThenYesOn3rd,
        consents: [
          ['recording', false],
          ['transcript', true],
        ],
        instructions: [
          `${greeting}${firstQuestion}`,
          transcriptOnlyQuestion,
          transcriptOnlyQuestion,
          transcriptOnlyQuestion,
          askForQuestion,
        ],
      },
    ];
    const results: unknown[] = [];
    for (const testCase of cases) {
      const { session, realtime, store, twilio } = createSession();
      await startCall(session, realtime, twilio);
      await replyToEach(realtime, testCase.replies);
      results.push({
        name: testCase.name,
        consents: store.consents,
        instructions: realtime.instructionsSent(),
      });
    }
    expect(results).toEqual(
      cases.map((testCase) => ({
        name: testCase.name,
        consents: testCase.consents,
        instructions: testCase.instructions,
      })),
    );
  });

  it('counts a third reply that is neither yes nor no as not consented and lets the call go on', async () => {
    const cases = [
      {
        name: 'recording question, third reply unclear',
        replies: ['うーん', 'ええと', 'まだ'],
        consents: [['recording', false]],
        instructions: [`${greeting}${firstQuestion}`, firstQuestion, firstQuestion, transcriptOnlyQuestion],
      },
      {
        name: 'transcript question, third reply unclear',
        replies: ['いいえ', 'うーん', 'ええと', 'まだ'],
        consents: [
          ['recording', false],
          ['transcript', false],
        ],
        instructions: [
          `${greeting}${firstQuestion}`,
          transcriptOnlyQuestion,
          transcriptOnlyQuestion,
          transcriptOnlyQuestion,
          askForQuestion,
        ],
      },
    ];
    const results: unknown[] = [];
    for (const testCase of cases) {
      const { session, realtime, store, twilio } = createSession();
      await startCall(session, realtime, twilio);
      await replyToEach(realtime, testCase.replies);
      results.push({
        name: testCase.name,
        consents: store.consents,
        instructions: realtime.instructionsSent(),
      });
    }
    expect(results).toEqual(
      cases.map((testCase) => ({
        name: testCase.name,
        consents: testCase.consents,
        instructions: testCase.instructions,
      })),
    );
  });

  it('stores no audio and no transcript once a consent question is counted as not consented', async () => {
    const cases = [
      {
        name: 'both questions unclear on the third reply',
        replies: ['うーん', 'ええと', 'まだ', 'うーん', 'ええと', 'まだ'],
      },
      {
        name: 'recording refused, transcript unclear on the third reply',
        replies: ['いいえ', 'うーん', 'ええと', 'まだ'],
      },
      {
        name: 'recording unclear on the third reply, transcript refused',
        replies: ['うーん', 'ええと', 'まだ', 'いいえ'],
      },
    ];
    const results: unknown[] = [];
    for (const testCase of cases) {
      const { session, realtime, store, twilio } = createSession();
      await startCall(session, realtime, twilio);
      await replyToEach(realtime, testCase.replies);
      await session.handleSocketMessage(twilio.media());
      utterance(realtime, '見積もりをお願いしたいです');
      await settle();
      realtime.emit({ type: 'response.output_audio_transcript.done', transcript: '承知しました。' });
      await settle();
      await session.handleSocketMessage(twilio.media());
      results.push({
        name: testCase.name,
        consents: store.consents,
        audio: store.audio,
        segments: store.segments,
      });
    }
    expect(results).toEqual(
      cases.map((testCase) => ({
        name: testCase.name,
        consents: [
          ['recording', false],
          ['transcript', false],
        ],
        audio: [],
        segments: [],
      })),
    );
  });
});
