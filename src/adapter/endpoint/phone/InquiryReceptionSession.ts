import type { PhoneRecordingMode } from '../../../domain/entity/phone-line/PhoneLineModes';
import { realtimeResponseCostMicroYen } from '../../../domain/policy/PhoneAiCost';
import {
  parseYesNo,
  recordingConsentQuestion,
  transcriptConsentQuestion,
} from '../../../domain/policy/PhoneConsentQuestion';
import {
  emptyReceptionIntakeAnswers,
  isReadbackRejected,
  maxReceptionCallMs,
  maxReceptionIntakeAsks,
  nextReceptionIntakeItem,
  type ReceptionIntakeAnswers,
  type ReceptionIntakeItem,
  receptionIntakeItemNamed,
} from '../../../domain/policy/ReceptionIntake';
import { spokenPhoneNumber } from '../../../domain/policy/SpokenPhoneNumber';
import type { CallEndedNotifier } from '../../../domain/usecase/adapter-interface/CallEndedNotifier';
import { type HandoffReason, handoffSentence, type RealtimeConnection, withdrawalSentence } from './InquiryCallSession';

export interface InquiryReceptionStore {
  recordConsent(consentType: 'recording' | 'transcript', granted: boolean): Promise<void>;
  appendTranscriptSegment(segment: { speaker: 'visitor' | 'ai'; text: string; startOffsetMs: number }): Promise<void>;
  appendRecordingAudio(payloadBase64: string): void;
  recordReceivedAudio(payloadBase64: string): void;
  recordAiCost(costMicroYen: number): Promise<void>;
  saveReception(answers: ReceptionIntakeAnswers): Promise<void>;
  endCall(endedAt: string): Promise<void>;
  isAiSpendLimitReached(): Promise<boolean>;
  recordHandoff(reason: HandoffReason): Promise<void>;
  recordContactPhone(phone: string): Promise<void>;
  withdrawCallContent(withdrawnAt: string): Promise<void>;
}

export interface InquiryReceptionSessionDeps {
  readonly realtime: RealtimeConnection;
  readonly store: InquiryReceptionStore;
  readonly clock: () => string;
  readonly companyName: string;
  readonly greetingPrefix: string;
  readonly callerPhoneNumber: string | null;
  readonly recordingMode: PhoneRecordingMode;
  readonly tenantId: string;
  readonly inquiryCallId: string;
  readonly reportAnswerFailure: (error: unknown) => Promise<void>;
  readonly callEndedNotifier: CallEndedNotifier;
}

export const announcementFor = (greetingPrefix: string, companyName: string): string =>
  `${greetingPrefix}${companyName}です。AI が受け付けております。この通話は録音しています。`;

export const intakeQuestions: Readonly<Record<Exclude<ReceptionIntakeItem, 'callbackPhoneNumber'>, string>> = {
  purpose: 'ご用件をお聞かせください。',
  companyName: '会社名をお聞かせください。',
  personName: 'お名前をお聞かせください。',
};

export const callbackNumberQuestion = '折り返しのお電話番号をお聞かせください。';
export const closingSentence = '担当の者から折り返しご連絡します。';
export const readbackWhichQuestion = '違う項目を、ご用件、会社名、お名前、折り返し先のうちからお聞かせください。';
export const goodbyeMarkName = 'goodbye';
export const listenOnlyInstructions =
  'You are a reception line. Speak only the exact text given in each response instruction, and never answer questions.';

type Stage =
  | 'recording_question'
  | 'transcript_question'
  | 'intake'
  | 'callback_confirm_caller'
  | 'callback_ask_number'
  | 'callback_confirm_number'
  | 'readback'
  | 'readback_which'
  | 'contact'
  | 'closing';

interface TwilioReceptionMessage {
  readonly event?: string;
  readonly start?: { readonly streamSid: string };
  readonly media?: { readonly payload?: string };
  readonly mark?: { readonly name?: string };
  readonly dtmf?: { readonly digit?: string };
}

export class InquiryReceptionSession {
  private streamSid = '';
  private startedAtMs = 0;
  private stage: Stage = 'intake';
  private answers: ReceptionIntakeAnswers = emptyReceptionIntakeAnswers;
  private asks: Record<ReceptionIntakeItem, number> = {
    purpose: 0,
    companyName: 0,
    personName: 0,
    callbackPhoneNumber: 0,
  };
  private consentAsks = 0;
  private readbackAsks = 0;
  private withdrawn = false;
  private recordingConsent = false;
  private transcriptConsent = false;
  private pendingCallbackNumber: string | null = null;
  private readonly outbound: string[] = [];
  private readonly speechQueue: Array<{ text: string; closing: boolean }> = [];
  private speaking = false;
  private finishedFlag = false;
  private ended = false;
  private closingResponse = false;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly deps: InquiryReceptionSessionDeps) {
    this.deps.realtime.onEvent((raw) => {
      void this.serially(() => this.handleRealtimeEvent(raw));
    });
  }

  get isFinished(): boolean {
    return this.finishedFlag;
  }

  private serially<T>(task: () => Promise<T>): Promise<T> {
    const next = this.queue.then(task, task);
    this.queue = next.catch(() => undefined);
    return next;
  }

  handleSocketMessage(raw: string): Promise<string[]> {
    return this.serially(() => this.handleCallerMessage(raw));
  }

  private async handleCallerMessage(raw: string): Promise<string[]> {
    const message = JSON.parse(raw) as TwilioReceptionMessage;
    if (this.streamSid !== '' && !this.ended && this.stage !== 'closing' && this.offsetMs() >= maxReceptionCallMs)
      await this.giveUpAndClose();
    if (message.event === 'start' && message.start !== undefined) {
      this.streamSid = message.start.streamSid;
      this.startedAtMs = Date.parse(this.deps.clock());
      await this.begin();
    } else if (message.event === 'media' && message.media?.payload !== undefined && !this.ended) {
      this.deps.store.recordReceivedAudio(message.media.payload);
      this.deps.realtime.send(JSON.stringify({ type: 'input_audio_buffer.append', audio: message.media.payload }));
      if (this.recordingConsent) this.deps.store.appendRecordingAudio(message.media.payload);
    } else if (message.event === 'dtmf' && message.dtmf?.digit === '9') {
      await this.withdraw();
    } else if (message.event === 'mark' && message.mark?.name === goodbyeMarkName) {
      await this.finish();
    } else if (message.event === 'stop') {
      await this.finish();
    }
    return this.outbound.splice(0);
  }

  private async begin(): Promise<void> {
    if (this.deps.recordingMode === 'announce_recording') {
      this.recordingConsent = true;
      this.transcriptConsent = true;
      await this.deps.store.recordConsent('recording', true);
      await this.deps.store.recordConsent('transcript', true);
      this.stage = 'intake';
      this.speak(`${announcementFor(this.deps.greetingPrefix, this.deps.companyName)}${intakeQuestions.purpose}`);
      return;
    }
    this.stage = 'recording_question';
    this.consentAsks = 1;
    this.speak(`${this.deps.greetingPrefix}${recordingConsentQuestion}`);
  }

  private async handleRealtimeEvent(raw: string): Promise<void> {
    const event = JSON.parse(raw) as {
      type?: string;
      delta?: string;
      transcript?: unknown;
      error?: unknown;
      response?: unknown;
    };
    switch (event.type) {
      case 'response.output_audio.delta':
        if (event.delta !== undefined) this.pushMedia(event.delta);
        return;
      case 'input_audio_buffer.speech_started':
        this.outbound.push(JSON.stringify({ event: 'clear', streamSid: this.streamSid }));
        return;
      case 'conversation.item.input_audio_transcription.completed':
        await this.handleVisitorUtterance(String(event.transcript ?? ''));
        return;
      case 'response.output_audio_transcript.done':
        if (this.transcriptConsent && event.transcript !== undefined)
          await this.deps.store.appendTranscriptSegment({
            speaker: 'ai',
            text: String(event.transcript),
            startOffsetMs: this.offsetMs(),
          });
        return;
      case 'response.done':
        await this.onResponseDone(event.response);
        return;
      case 'error':
      case 'conversation.item.input_audio_transcription.failed':
        console.error(event.type, event.error);
        await this.deps.reportAnswerFailure(event.error);
        if (event.type === 'conversation.item.input_audio_transcription.failed') await this.handleVisitorUtterance('');
        return;
      default:
        return;
    }
  }

  private async onResponseDone(response: unknown): Promise<void> {
    if (response !== null && typeof response === 'object') {
      const usage = (response as { usage?: Parameters<typeof realtimeResponseCostMicroYen>[0] }).usage;
      if (usage !== undefined) await this.deps.store.recordAiCost(realtimeResponseCostMicroYen(usage));
    }
    this.speaking = false;
    if (this.closingResponse) {
      this.closingResponse = false;
      this.outbound.push(JSON.stringify({ event: 'mark', streamSid: this.streamSid, mark: { name: goodbyeMarkName } }));
      return;
    }
    const next = this.speechQueue.shift();
    if (next !== undefined) this.speakNow(next.text, next.closing);
  }

  private async handleVisitorUtterance(text: string): Promise<void> {
    const trimmed = text.trim();
    if (this.withdrawn || this.stage === 'closing') return;
    if (this.stage === 'recording_question' || this.stage === 'transcript_question') {
      await this.handleConsentReply(trimmed);
      return;
    }
    if (this.transcriptConsent && trimmed !== '')
      await this.deps.store.appendTranscriptSegment({
        speaker: 'visitor',
        text: trimmed,
        startOffsetMs: this.offsetMs(),
      });
    if (this.stage === 'contact') {
      await this.handleContactPhone(trimmed);
      return;
    }
    if (await this.deps.store.isAiSpendLimitReached()) {
      await this.handoff('monthly_ai_usage_limit');
      return;
    }
    if (this.stage === 'intake') {
      await this.handleIntakeAnswer(trimmed);
      return;
    }
    if (this.stage === 'readback') {
      await this.handleReadbackReply(trimmed);
      return;
    }
    if (this.stage === 'readback_which') {
      await this.handleReadbackWhich(trimmed);
      return;
    }
    if (this.stage === 'callback_confirm_caller') {
      await this.handleCallerNumberReply(trimmed);
      return;
    }
    if (this.stage === 'callback_ask_number') {
      await this.handleSpokenNumber(trimmed);
      return;
    }
    if (this.stage === 'callback_confirm_number') {
      await this.handleSpokenNumberConfirmation(trimmed);
    }
  }

  private async handleConsentReply(text: string): Promise<void> {
    const answer = parseYesNo(text);
    if (answer === null && this.consentAsks < maxReceptionIntakeAsks + 1) {
      this.consentAsks += 1;
      this.speak(this.stage === 'recording_question' ? recordingConsentQuestion : transcriptConsentQuestion);
      return;
    }
    const granted = answer === true;
    if (this.stage === 'recording_question') {
      this.recordingConsent = granted;
      await this.deps.store.recordConsent('recording', granted);
      if (granted) {
        this.transcriptConsent = true;
        await this.deps.store.recordConsent('transcript', true);
        this.enterIntake();
        return;
      }
      this.stage = 'transcript_question';
      this.consentAsks = 1;
      this.speak(transcriptConsentQuestion);
      return;
    }
    this.transcriptConsent = granted;
    await this.deps.store.recordConsent('transcript', granted);
    this.enterIntake();
  }

  private enterIntake(): void {
    this.stage = 'intake';
    this.speak(intakeQuestions.purpose);
  }

  private async handleIntakeAnswer(text: string): Promise<void> {
    const item = nextReceptionIntakeItem(this.answers);
    if (item === null) return this.startReadback();
    if (item === 'callbackPhoneNumber') {
      this.startCallbackStep();
      return;
    }
    if (text === '') {
      if (this.asks[item] >= maxReceptionIntakeAsks) {
        await this.giveUpAndClose();
        return;
      }
      this.asks[item] += 1;
      this.speak(intakeQuestions[item]);
      return;
    }
    this.answers = { ...this.answers, [item]: text };
    await this.deps.store.saveReception(this.answers);
    this.askNextOrClose();
  }

  private askNextOrClose(): void {
    const next = nextReceptionIntakeItem(this.answers);
    if (next === null) {
      this.startReadback();
      return;
    }
    if (next === 'callbackPhoneNumber') {
      this.startCallbackStep();
      return;
    }
    this.speak(intakeQuestions[next]);
  }

  private startCallbackStep(): void {
    if (this.deps.callerPhoneNumber === null) {
      this.stage = 'callback_ask_number';
      this.speak(callbackNumberQuestion);
      return;
    }
    this.stage = 'callback_confirm_caller';
    this.speak(`折り返しのお電話番号は、${this.deps.callerPhoneNumber}でよろしいでしょうか。`);
  }

  private async handleCallerNumberReply(text: string): Promise<void> {
    const answer = parseYesNo(text);
    if (answer === null) {
      if (this.asks.callbackPhoneNumber >= maxReceptionIntakeAsks) {
        await this.giveUpAndClose();
        return;
      }
      this.asks.callbackPhoneNumber += 1;
      this.speak(`折り返しのお電話番号は、${this.deps.callerPhoneNumber}でよろしいでしょうか。`);
      return;
    }
    if (answer === true && this.deps.callerPhoneNumber !== null) {
      this.answers = { ...this.answers, callbackPhoneNumber: this.deps.callerPhoneNumber };
      await this.deps.store.saveReception(this.answers);
      this.startReadback();
      return;
    }
    this.stage = 'callback_ask_number';
    this.speak(callbackNumberQuestion);
  }

  private async handleSpokenNumber(text: string): Promise<void> {
    const number = spokenPhoneNumber(text);
    if (number === null) {
      if (this.asks.callbackPhoneNumber >= maxReceptionIntakeAsks) {
        await this.giveUpAndClose();
        return;
      }
      this.asks.callbackPhoneNumber += 1;
      this.speak(callbackNumberQuestion);
      return;
    }
    this.pendingCallbackNumber = number;
    this.stage = 'callback_confirm_number';
    this.speak(`${number}でよろしいでしょうか。`);
  }

  private async handleSpokenNumberConfirmation(text: string): Promise<void> {
    const answer = parseYesNo(text);
    if (answer === true && this.pendingCallbackNumber !== null) {
      this.answers = { ...this.answers, callbackPhoneNumber: this.pendingCallbackNumber };
      this.pendingCallbackNumber = null;
      await this.deps.store.saveReception(this.answers);
      this.startReadback();
      return;
    }
    if (this.asks.callbackPhoneNumber >= maxReceptionIntakeAsks) {
      await this.giveUpAndClose();
      return;
    }
    this.asks.callbackPhoneNumber += 1;
    this.stage = 'callback_ask_number';
    this.speak(callbackNumberQuestion);
  }

  private async giveUpAndClose(): Promise<void> {
    if (this.stage === 'closing') return;
    await this.deps.store.saveReception(this.answers);
    this.close();
  }

  private startReadback(): void {
    const { purpose, companyName, personName, callbackPhoneNumber } = this.answers;
    if (purpose === null || companyName === null || personName === null || callbackPhoneNumber === null) {
      this.close();
      return;
    }
    this.readbackAsks = 0;
    this.speakReadback(purpose, companyName, personName, callbackPhoneNumber);
  }

  private speakReadback(purpose: string, companyName: string, personName: string, callbackPhoneNumber: string): void {
    this.stage = 'readback';
    this.speak(
      `ご用件は${purpose}、会社名は${companyName}、お名前は${personName}、折り返し先は${callbackPhoneNumber}でよろしいでしょうか。`,
    );
  }

  private async handleReadbackReply(text: string): Promise<void> {
    if (parseYesNo(text) === true) {
      this.close();
      return;
    }
    if (isReadbackRejected(text)) {
      const item = receptionIntakeItemNamed(text);
      if (item !== null) {
        this.reaskItem(item);
        return;
      }
      this.stage = 'readback_which';
      this.speak(readbackWhichQuestion);
      return;
    }
    if (this.readbackAsks >= maxReceptionIntakeAsks) {
      await this.giveUpAndClose();
      return;
    }
    this.readbackAsks += 1;
    this.repeatReadback();
  }

  private async handleReadbackWhich(text: string): Promise<void> {
    const item = receptionIntakeItemNamed(text);
    if (item !== null) {
      this.reaskItem(item);
      return;
    }
    if (this.readbackAsks >= maxReceptionIntakeAsks) {
      await this.giveUpAndClose();
      return;
    }
    this.readbackAsks += 1;
    this.speak(readbackWhichQuestion);
  }

  private repeatReadback(): void {
    const { purpose, companyName, personName, callbackPhoneNumber } = this.answers;
    if (purpose === null || companyName === null || personName === null || callbackPhoneNumber === null) return;
    this.speakReadback(purpose, companyName, personName, callbackPhoneNumber);
  }

  private reaskItem(item: ReceptionIntakeItem): void {
    this.answers = { ...this.answers, [item]: null };
    this.asks[item] = 0;
    if (item === 'callbackPhoneNumber') {
      this.startCallbackStep();
      return;
    }
    this.stage = 'intake';
    this.speak(intakeQuestions[item]);
  }

  private async handleContactPhone(text: string): Promise<void> {
    const phone = spokenPhoneNumber(text);
    if (phone === null) return;
    await this.deps.store.recordContactPhone(phone);
    if (this.answers.callbackPhoneNumber === null) {
      this.answers = { ...this.answers, callbackPhoneNumber: phone };
      await this.deps.store.saveReception(this.answers);
    }
    this.close();
  }

  private async handoff(reason: HandoffReason): Promise<void> {
    this.stage = 'contact';
    await this.deps.store.recordHandoff(reason);
    this.speak(handoffSentence);
  }

  private async withdraw(): Promise<void> {
    this.withdrawn = true;
    this.recordingConsent = false;
    this.transcriptConsent = false;
    await this.deps.store.withdrawCallContent(this.deps.clock());
    this.stage = 'contact';
    this.speak(withdrawalSentence);
  }

  private close(): void {
    if (this.stage === 'closing') return;
    this.stage = 'closing';
    this.speechQueue.length = 0;
    this.speechQueue.push({ text: closingSentence, closing: true });
    if (!this.speaking) {
      const next = this.speechQueue.shift();
      if (next !== undefined) this.speakNow(next.text, true);
    }
  }

  private speak(text: string): void {
    if (this.ended) return;
    if (this.speaking) {
      this.speechQueue.push({ text, closing: false });
      return;
    }
    this.speakNow(text, false);
  }

  private speakNow(text: string, closing: boolean): void {
    if (this.ended) return;
    this.speaking = true;
    const instructions = `次の文を一字も変えずに、そのまま読み上げてください。ほかには何も言わないでください。\n${text}`;
    this.deps.realtime.send(
      JSON.stringify({ type: 'response.create', response: { instructions, tool_choice: 'none' } }),
    );
    this.closingResponse = closing;
    if (closing) this.stage = 'closing';
  }

  private async finish(): Promise<void> {
    if (this.ended) return;
    this.ended = true;
    this.finishedFlag = true;
    await this.deps.store.saveReception(this.answers);
    await this.deps.store.endCall(this.deps.clock());
    await this.deps.callEndedNotifier.notify({ tenantId: this.deps.tenantId, inquiryId: this.deps.inquiryCallId });
    this.deps.realtime.close();
  }

  private offsetMs(): number {
    return Math.max(0, Date.parse(this.deps.clock()) - this.startedAtMs);
  }

  private pushMedia(payload: string): void {
    if (this.recordingConsent) this.deps.store.appendRecordingAudio(payload);
    this.outbound.push(JSON.stringify({ event: 'media', streamSid: this.streamSid, media: { payload } }));
  }
}
