import { describe, expect, it } from 'vitest';
import { recordingConsentQuestion } from '../../../domain/policy/PhoneConsentQuestion';
import type { ReceptionIntakeAnswers } from '../../../domain/policy/ReceptionIntake';
import type { CallEndedNotifier } from '../../../domain/usecase/adapter-interface/CallEndedNotifier';
import { greeting, handoffSentence, type RealtimeConnection, withdrawalSentence } from './InquiryCallSession';
import {
  announcementFor,
  callbackNumberQuestion,
  closingSentence,
  InquiryReceptionSession,
  type InquiryReceptionSessionDeps,
  type InquiryReceptionStore,
  intakeQuestions,
  readbackWhichQuestion,
} from './InquiryReceptionSession';

const companyName = 'Sample Company';
const callerPhoneNumber = '0312345678';
const instructionPrefix = '次の文を一字も変えずに、そのまま読み上げてください。ほかには何も言わないでください。\n';

class RealtimeFake implements RealtimeConnection {
  readonly sent: Array<Record<string, unknown>> = [];
  closed = false;
  private readonly handlers: Array<(event: string) => void> = [];
  send(event: string): void {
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
  spokenTexts(): string[] {
    return this.sent
      .filter((event) => event.type === 'response.create')
      .map((event) => {
        const instructions = (event.response as { instructions: string }).instructions;
        return instructions.slice(instructionPrefix.length);
      });
  }
}

class StoreFake implements InquiryReceptionStore {
  readonly consents: Array<[string, boolean]> = [];
  readonly saved: ReceptionIntakeAnswers[] = [];
  readonly handoffs: string[] = [];
  readonly contactPhones: string[] = [];
  withdrawn = 0;
  limitReached = false;
  ended: string[] = [];
  async recordConsent(type: 'recording' | 'transcript', granted: boolean): Promise<void> {
    this.consents.push([type, granted]);
  }
  async appendTranscriptSegment(): Promise<void> {}
  appendRecordingAudio(): void {}
  recordReceivedAudio(): void {}
  async recordAiCost(): Promise<void> {}
  async saveReception(answers: ReceptionIntakeAnswers): Promise<void> {
    this.saved.push(answers);
  }
  async endCall(endedAt: string): Promise<void> {
    this.ended.push(endedAt);
  }
  async isAiSpendLimitReached(): Promise<boolean> {
    return this.limitReached;
  }
  async recordHandoff(reason: string): Promise<void> {
    this.handoffs.push(reason);
  }
  async recordContactPhone(phone: string): Promise<void> {
    this.contactPhones.push(phone);
  }
  async withdrawCallContent(): Promise<void> {
    this.withdrawn += 1;
  }
}

const settle = async () => {
  for (let index = 0; index < 5; index += 1) await new Promise((resolve) => setTimeout(resolve, 0));
};

const createHarness = (
  overrides: Partial<Pick<InquiryReceptionSessionDeps, 'recordingMode' | 'callerPhoneNumber' | 'clock'>>,
) => {
  const realtime = new RealtimeFake();
  const store = new StoreFake();
  const notified: Array<{ tenantId: string; inquiryId: string }> = [];
  const callEndedNotifier: CallEndedNotifier = {
    async notify(input) {
      notified.push(input);
    },
  };
  const session = new InquiryReceptionSession({
    realtime,
    store,
    clock: overrides.clock ?? (() => '2026-12-29T03:00:05.000Z'),
    companyName,
    greetingPrefix: greeting,
    callerPhoneNumber: 'callerPhoneNumber' in overrides ? (overrides.callerPhoneNumber ?? null) : callerPhoneNumber,
    recordingMode: overrides.recordingMode ?? 'announce_recording',
    tenantId: 'tenant-1',
    inquiryCallId: 'inq-1',
    reportAnswerFailure: async () => {},
    callEndedNotifier,
  });
  const socket = (event: Record<string, unknown>) => session.handleSocketMessage(JSON.stringify(event));
  const say = async (transcript: string) => {
    realtime.emit({ type: 'conversation.item.input_audio_transcription.completed', transcript });
    await settle();
  };
  const finishSpeech = async () => {
    realtime.emit({ type: 'response.done', response: {} });
    await settle();
  };
  return { session, realtime, store, notified, socket, say, finishSpeech };
};

describe('InquiryReceptionSession', () => {
  it('announces the recording with the company name and asks the purpose in announce mode', async () => {
    const { socket, realtime, store } = createHarness({ recordingMode: 'announce_recording' });
    await socket({ event: 'start', start: { streamSid: 'MZ1' } });
    expect(realtime.spokenTexts()).toEqual([`${announcementFor(greeting, companyName)}${intakeQuestions.purpose}`]);
    expect(store.consents).toEqual([
      ['recording', true],
      ['transcript', true],
    ]);
  });

  it('asks the recording consent first in ask mode', async () => {
    const { socket, realtime, store } = createHarness({ recordingMode: 'ask_consent' });
    await socket({ event: 'start', start: { streamSid: 'MZ1' } });
    expect(realtime.spokenTexts()).toEqual([`${greeting}${recordingConsentQuestion}`]);
    expect(store.consents).toEqual([]);
  });

  it('takes purpose, company and name, reads the caller number back and hangs up after the closing sentence', async () => {
    const { socket, say, finishSpeech, realtime, store, notified, session } = createHarness({});
    await socket({ event: 'start', start: { streamSid: 'MZ1' } });
    await finishSpeech();
    await say('見積もりをお願いします');
    await finishSpeech();
    await say('株式会社サンプル');
    await finishSpeech();
    await say('サンプル太郎');
    await finishSpeech();
    expect(realtime.spokenTexts().at(-1)).toBe(`折り返しのお電話番号は、${callerPhoneNumber}でよろしいでしょうか。`);
    await say('はい');
    await finishSpeech();
    expect(realtime.spokenTexts().at(-1)).toBe(
      `ご用件は見積もりをお願いします、会社名は株式会社サンプル、お名前はサンプル太郎、折り返し先は${callerPhoneNumber}でよろしいでしょうか。`,
    );
    await say('はい');
    await finishSpeech();
    expect(realtime.spokenTexts().at(-1)).toBe(closingSentence);
    expect(store.saved.at(-1)).toEqual({
      purpose: '見積もりをお願いします',
      companyName: '株式会社サンプル',
      personName: 'サンプル太郎',
      callbackPhoneNumber: callerPhoneNumber,
    });
    const outbound = await socket({ event: 'media', media: { payload: 'AAAA' } });
    expect(outbound).toEqual([JSON.stringify({ event: 'mark', streamSid: 'MZ1', mark: { name: 'goodbye' } })]);
    await socket({ event: 'mark', mark: { name: 'goodbye' } });
    expect(session.isFinished).toBe(true);
    expect(store.ended).toEqual(['2026-12-29T03:00:05.000Z']);
    expect(notified).toEqual([{ tenantId: 'tenant-1', inquiryId: 'inq-1' }]);
    expect(realtime.closed).toBe(true);
  });

  it('asks for the number when the caller number is unknown and reads the spoken number back', async () => {
    const { socket, say, finishSpeech, realtime, store } = createHarness({ callerPhoneNumber: null });
    await socket({ event: 'start', start: { streamSid: 'MZ1' } });
    await finishSpeech();
    await say('見積もり');
    await finishSpeech();
    await say('会社名');
    await finishSpeech();
    await say('担当者名');
    await finishSpeech();
    expect(realtime.spokenTexts().at(-1)).toBe(callbackNumberQuestion);
    await say('090-1234-5678');
    await finishSpeech();
    expect(realtime.spokenTexts().at(-1)).toBe('09012345678でよろしいでしょうか。');
    await say('はい');
    await finishSpeech();
    expect(realtime.spokenTexts().at(-1)).toBe(
      'ご用件は見積もり、会社名は会社名、お名前は担当者名、折り返し先は09012345678でよろしいでしょうか。',
    );
    await say('はい');
    await finishSpeech();
    expect(store.saved.at(-1)?.callbackPhoneNumber).toBe('09012345678');
  });

  it('asks again only the item the caller says is wrong, then reads all four back again', async () => {
    const { socket, say, finishSpeech, realtime, store } = createHarness({});
    await socket({ event: 'start', start: { streamSid: 'MZ1' } });
    await finishSpeech();
    await say('見積もり');
    await finishSpeech();
    await say('株式会社A');
    await finishSpeech();
    await say('担当A');
    await finishSpeech();
    await say('はい');
    await finishSpeech();
    await say('いいえ、会社名が違います');
    await finishSpeech();
    expect(realtime.spokenTexts().at(-1)).toBe(intakeQuestions.companyName);
    await say('株式会社B');
    await finishSpeech();
    expect(realtime.spokenTexts().at(-1)).toBe(
      `ご用件は見積もり、会社名は株式会社B、お名前は担当A、折り返し先は${callerPhoneNumber}でよろしいでしょうか。`,
    );
    await say('はい');
    await finishSpeech();
    expect(realtime.spokenTexts().at(-1)).toBe(closingSentence);
    expect(store.saved.at(-1)?.companyName).toBe('株式会社B');
    expect(store.saved.at(-1)?.personName).toBe('担当A');
  });

  it('asks which item is wrong when the caller rejects the readback without naming one', async () => {
    const { socket, say, finishSpeech, realtime } = createHarness({});
    await socket({ event: 'start', start: { streamSid: 'MZ1' } });
    await finishSpeech();
    await say('見積もり');
    await finishSpeech();
    await say('株式会社A');
    await finishSpeech();
    await say('担当A');
    await finishSpeech();
    await say('はい');
    await finishSpeech();
    await say('違います');
    await finishSpeech();
    expect(realtime.spokenTexts().at(-1)).toBe(readbackWhichQuestion);
    await say('お名前');
    await finishSpeech();
    expect(realtime.spokenTexts().at(-1)).toBe(intakeQuestions.personName);
  });

  it('ends the call with the closing sentence and keeps the partial data at ten minutes', async () => {
    let now = Date.parse('2026-12-29T03:00:05.000Z');
    const { socket, say, finishSpeech, realtime, store, session } = createHarness({
      clock: () => new Date(now).toISOString(),
    });
    await socket({ event: 'start', start: { streamSid: 'MZ1' } });
    await finishSpeech();
    await say('見積もり');
    await finishSpeech();
    now += 10 * 60 * 1000;
    await socket({ event: 'media', media: { payload: 'AAAA' } });
    await finishSpeech();
    expect(realtime.spokenTexts().at(-1)).toBe(closingSentence);
    expect(store.saved.at(-1)?.purpose).toBe('見積もり');
    expect(session.isFinished).toBe(false);
  });

  it('hands off with the spoken sentence when the monthly AI usage limit is reached, as the answer call does', async () => {
    const { socket, say, finishSpeech, realtime, store } = createHarness({});
    await socket({ event: 'start', start: { streamSid: 'MZ1' } });
    await finishSpeech();
    store.limitReached = true;
    await say('見積もり');
    await finishSpeech();
    expect(store.handoffs).toEqual(['monthly_ai_usage_limit']);
    expect(realtime.spokenTexts().at(-1)).toBe(handoffSentence);
    await say('090-1234-5678');
    await finishSpeech();
    expect(store.contactPhones).toEqual(['09012345678']);
    expect(realtime.spokenTexts().at(-1)).toBe(closingSentence);
  });

  it('stops the recording and transcript on the DTMF 9 withdrawal, as the answer call does', async () => {
    const { socket, finishSpeech, realtime, store } = createHarness({});
    await socket({ event: 'start', start: { streamSid: 'MZ1' } });
    await finishSpeech();
    await socket({ event: 'dtmf', dtmf: { digit: '9' } });
    await finishSpeech();
    expect(store.withdrawn).toBe(1);
    expect(realtime.spokenTexts().at(-1)).toBe(withdrawalSentence);
  });

  it('asks an empty answer again at most twice, then ends the call and keeps the partial data', async () => {
    const { socket, say, finishSpeech, realtime, store, notified } = createHarness({});
    await socket({ event: 'start', start: { streamSid: 'MZ1' } });
    await finishSpeech();
    await say('');
    await finishSpeech();
    await say('');
    await finishSpeech();
    await say('');
    await finishSpeech();
    expect(realtime.spokenTexts().slice(1)).toEqual([
      intakeQuestions.purpose,
      intakeQuestions.purpose,
      `${closingSentence}`,
    ]);
    expect(store.saved.at(-1)).toEqual({
      purpose: null,
      companyName: null,
      personName: null,
      callbackPhoneNumber: null,
    });
    await socket({ event: 'stop' });
    expect(notified).toHaveLength(1);
  });

  it('saves the partial answers and notifies the end when the caller hangs up before the intake is complete', async () => {
    const { socket, say, finishSpeech, store, notified, session } = createHarness({});
    await socket({ event: 'start', start: { streamSid: 'MZ1' } });
    await finishSpeech();
    await say('見積もりをお願いします');
    await finishSpeech();
    await socket({ event: 'stop' });
    expect(store.saved.at(-1)).toEqual({
      purpose: '見積もりをお願いします',
      companyName: null,
      personName: null,
      callbackPhoneNumber: null,
    });
    expect(notified).toHaveLength(1);
    expect(session.isFinished).toBe(true);
  });
});
