import { describe, expect, it } from 'vitest';
import { recordingConsentQuestion } from '../../../domain/policy/PhoneConsentQuestion';
import type { ReceptionIntakeAnswers } from '../../../domain/policy/ReceptionIntake';
import type { CallEndedNotifier } from '../../../domain/usecase/adapter-interface/CallEndedNotifier';
import { greeting, type RealtimeConnection } from './InquiryCallSession';
import {
  announcementFor,
  callbackNumberQuestion,
  closingSentence,
  InquiryReceptionSession,
  type InquiryReceptionSessionDeps,
  type InquiryReceptionStore,
  intakeQuestions,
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
}

const settle = async () => {
  for (let index = 0; index < 5; index += 1) await new Promise((resolve) => setTimeout(resolve, 0));
};

const createHarness = (
  overrides: Partial<Pick<InquiryReceptionSessionDeps, 'recordingMode' | 'callerPhoneNumber'>>,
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
    clock: () => '2026-12-29T03:00:05.000Z',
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
    expect(realtime.spokenTexts().at(-1)).toBe(`折り返し先は${callerPhoneNumber}です。${closingSentence}`);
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
    expect(store.saved.at(-1)?.callbackPhoneNumber).toBe('09012345678');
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
