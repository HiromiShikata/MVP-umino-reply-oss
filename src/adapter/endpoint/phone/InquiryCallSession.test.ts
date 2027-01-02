import { describe, expect, it, vi } from 'vitest';
import {
  askForQuestion,
  greetingFor,
  type HandoffReason,
  handoffSentence,
  InquiryCallSession,
  type InquiryCallStore,
  parseYesNo,
  type RealtimeConnection,
  recordingQuestion,
  transcriptQuestion,
} from './InquiryCallSession';
import { createTwilioMediaStreamSimulator } from './TwilioMediaStreamSimulator.test-support';

const outOfHoursGuidance = 'ただいま受付時間外です。';
const clockIso = '2026-12-29T03:00:00.000Z';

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

const TEST_COMPANY_NAME = 'テスト株式会社';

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
    companyName: TEST_COMPANY_NAME,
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

describe('parseYesNo', () => {
  it.each([
    { text: 'はい', expected: true },
    { text: 'はい、お願いします。', expected: true },
    { text: 'いいえ', expected: false },
    { text: '結構です', expected: false },
    { text: 'わかりました', expected: null },
    { text: '', expected: null },
  ])('reads $text as $expected', ({ text, expected }) => {
    expect(parseYesNo(text)).toBe(expected);
  });
});

describe('InquiryCallSession', () => {
  it('greets, then asks for recording consent when the line is open', async () => {
    const { session, realtime, twilio } = createSession();
    await startCall(session, realtime, twilio);
    expect(realtime.instructionsSent()).toEqual([`${greetingFor(TEST_COMPANY_NAME)}${recordingQuestion}`]);
  });

  it('greets with the company name the session is configured with', async () => {
    const realtime = new RealtimeFake();
    const session = new InquiryCallSession({
      realtime,
      store: new StoreFake(),
      clock: () => clockIso,
      isReceptionOpen: () => true,
      outOfHoursGuidance,
      publishedKnowledgeIds: ['kd-published'],
      reportAnswerFailure: vi.fn(async () => undefined),
      companyName: '別の会社株式会社',
    });
    const twilio = createTwilioMediaStreamSimulator();
    await startCall(session, realtime, twilio);
    expect(realtime.instructionsSent()).toEqual([
      `お電話ありがとうございます。別の会社株式会社です。${recordingQuestion}`,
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
    expect(realtime.instructionsSent().at(-1)).toBe(transcriptQuestion);
  });

  it('asks the same question again when the answer is not yes or no', async () => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    utterance(realtime, 'えっと');
    await settle();
    expect(store.consents).toEqual([]);
    expect(realtime.instructionsSent().at(-1)).toBe(recordingQuestion);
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

  it('with recording consent only, buffers the inbound audio and stores no transcript', async () => {
    const { session, realtime, store, twilio } = createSession();
    await startCall(session, realtime, twilio);
    utterance(realtime, 'はい');
    await settle();
    await session.handleSocketMessage(twilio.media());
    utterance(realtime, '営業電話はかかってきますか');
    await settle();
    expect(store.audio).toHaveLength(1);
    expect(store.segments).toEqual([]);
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
    realtime.emit({ type: 'response.output_audio_transcript.done', transcript: recordingQuestion });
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
    utterance(realtime, 'いいえ');
    await settle();
    await session.handleSocketMessage(twilio.dtmf('9'));
    expect(store.withdrawals).toHaveLength(1);
    await session.handleSocketMessage(twilio.media());
    utterance(realtime, '質問です');
    await settle();
    expect(store.audio).toEqual([]);
    expect(store.segments).toEqual([]);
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
        instructions: `次の文を一字も変えずに、そのまま読み上げてください。ほかには何も言わないでください。\n${greetingFor(TEST_COMPANY_NAME)}${recordingQuestion}`,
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
      expect(realtime.instructionsSent().at(-1)).toBe(recordingQuestion);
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
