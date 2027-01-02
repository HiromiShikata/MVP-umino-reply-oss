import { realtimeResponseCostMicroYen } from '../../../domain/policy/PhoneAiCost';
import { recordingConsentQuestion, transcriptConsentQuestion } from '../../../domain/policy/PhoneConsentQuestion';

export interface InquiryCallStore {
  recordConsent(consentType: 'recording' | 'transcript', granted: boolean): Promise<void>;
  appendTranscriptSegment(segment: { speaker: 'visitor' | 'ai'; text: string; startOffsetMs: number }): Promise<void>;
  appendRecordingAudio(payloadBase64: string): void;
  recordHandoff(reason: HandoffReason): Promise<void>;
  recordContactPhone(phone: string): Promise<void>;
  withdrawCallContent(withdrawnAt: string): Promise<void>;
  endCall(endedAt: string): Promise<void>;
  isAiSpendLimitReached(): Promise<boolean>;
  recordAiCost(costMicroYen: number): Promise<void>;
  recordReceivedAudio(payloadBase64: string): void;
}

export interface RealtimeConnection {
  send(event: string): void;
  onEvent(handler: (event: string) => void): void;
  close(): void;
}

export type HandoffReason = 'outside_reception_hours' | 'ungrounded_answer' | 'monthly_ai_usage_limit';

export const greeting = 'お電話ありがとうございます。株式会社星砂ラボです。';
export const askForQuestion = 'ご用件をお聞かせください。';
export const handoffSentence = '担当者からご連絡します。お電話番号をお聞かせください。';
export const withdrawalSentence = '録音と文字起こしを取り消しました。';
export const contactThanks = 'ありがとうございます。担当者からご連絡します。';

export const answerGroundingTool = 'answer_grounding';

const ignoredInReply = /[\s、。，．！!？?…・]/g;
const yesWords = ['はい', 'ええ', 'うん'];
const yesPhrases = [
  'いいです',
  'いいですよ',
  'どうぞ',
  'お願いします',
  'お願いいたします',
  'よろしくお願いします',
  '大丈夫です',
  '構いません',
  'もちろんです',
  'もちろん',
  'そうです',
];
const clearYesReplies: ReadonlySet<string> = new Set([
  ...yesWords,
  ...yesPhrases,
  ...yesWords.flatMap((word) => yesPhrases.map((phrase) => `${word}${phrase}`)),
]);
const clearNoReplies: ReadonlySet<string> = new Set([
  'いいえ',
  'いえ',
  'いや',
  'だめ',
  '結構です',
  '困ります',
  'いいえ結構です',
]);
const consentObjects = ['録音も文字起こしも', '録音と文字起こし', '録音', '文字起こし'];
const consentParticles = ['は', 'も', 'まで', 'を', 'で', 'して'];
const affirmativeEndings = [
  '大丈夫です',
  '大丈夫',
  'いいです',
  'いいですよ',
  'お願いします',
  'お願いいたします',
  'よろしくお願いします',
  '構いません',
  'どうぞ',
  'もちろんです',
];
const yesWithConsentObjectPattern = new RegExp(
  `^(?:${yesWords.join('|')})(?:${consentObjects.join('|')})(?:${consentParticles.join('|')})*(?:${affirmativeEndings.join('|')})$`,
);

export const parseYesNo = (text: string): boolean | null => {
  const normalized = text.replace(ignoredInReply, '');
  if (clearYesReplies.has(normalized)) return true;
  if (clearNoReplies.has(normalized)) return false;
  if (
    [...clearNoReplies].some(
      (word) => normalized.startsWith(word) && !yesPhrases.some((phrase) => normalized.endsWith(phrase)),
    )
  )
    return false;
  if (yesWithConsentObjectPattern.test(normalized)) return true;
  return null;
};

const containsPhoneNumber = (text: string): string | null => {
  const normalized = text
    .replace(/[０-９]/g, (digit) => String.fromCharCode(digit.charCodeAt(0) - 0xfee0))
    .replace(/[\s\-ー－]/g, '');
  const match = /0\d{9,10}/.exec(normalized);
  return match === null ? null : match[0];
};

type Stage = 'recording_question' | 'transcript_question' | 'question' | 'contact';

export interface InquirySessionDeps {
  readonly realtime: RealtimeConnection;
  readonly store: InquiryCallStore;
  readonly clock: () => string;
  readonly isReceptionOpen: (utcIso: string) => boolean;
  readonly outOfHoursGuidance: string;
  readonly publishedKnowledgeIds: readonly string[];
  readonly reportAnswerFailure: (error: unknown) => Promise<void>;
  readonly texts?: {
    readonly greeting: string;
  };
}

interface TwilioMessage {
  readonly event?: string;
  readonly start?: { readonly streamSid: string };
  readonly media?: { readonly payload?: string };
  readonly dtmf?: { readonly digit?: string };
}

export class InquiryCallSession {
  private streamSid = '';
  private startedAtMs = 0;
  private stage: Stage = 'recording_question';
  private recordingConsent: boolean | null = null;
  private transcriptConsent: boolean | null = null;
  private withdrawn = false;
  private readonly outbound: string[] = [];
  private responseActive = false;
  private pendingResponse: { instructions?: string; grounding?: boolean; none?: boolean } | null = null;
  private readonly deps: InquirySessionDeps;
  private queue: Promise<unknown> = Promise.resolve();
  private ended = false;

  private get texts() {
    return this.deps.texts ?? { greeting };
  }

  constructor(deps: InquirySessionDeps) {
    this.deps = deps;
    this.deps.realtime.onEvent((raw) => {
      void this.serially(() => this.handleRealtimeEvent(raw));
    });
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
    const message = JSON.parse(raw) as TwilioMessage;
    if (message.event === 'start' && message.start !== undefined) {
      this.streamSid = message.start.streamSid;
      this.startedAtMs = Date.parse(this.deps.clock());
      if (!this.deps.isReceptionOpen(this.deps.clock())) {
        this.stage = 'contact';
        await this.handoff('outside_reception_hours', `${this.deps.outOfHoursGuidance}${handoffSentence}`);
      } else {
        this.respond(`${this.texts.greeting}${recordingConsentQuestion}`);
      }
    } else if (message.event === 'media' && message.media?.payload !== undefined) {
      this.deps.realtime.send(JSON.stringify({ type: 'input_audio_buffer.append', audio: message.media.payload }));
      this.deps.store.recordReceivedAudio(message.media.payload);
      if (this.recordingConsent === true && !this.withdrawn)
        this.deps.store.appendRecordingAudio(message.media.payload);
    } else if (message.event === 'dtmf' && message.dtmf?.digit === '9') {
      await this.withdraw();
    } else if (message.event === 'stop') {
      this.ended = true;
      await this.deps.store.endCall(this.deps.clock());
      this.deps.realtime.close();
    }
    return this.outbound.splice(0);
  }

  private async handleRealtimeEvent(raw: string): Promise<void> {
    const event = JSON.parse(raw) as {
      type?: string;
      delta?: string;
      transcript?: unknown;
      name?: string;
      arguments?: string;
      call_id?: string;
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
        await this.storeTranscriptIfConsented('ai', String(event.transcript ?? ''));
        return;
      case 'response.function_call_arguments.done':
        if (event.name === answerGroundingTool) await this.checkGrounding(event.arguments ?? '{}', event.call_id ?? '');
        return;
      case 'response.done':
        if (event.response !== undefined && event.response !== null && typeof event.response === 'object') {
          const response = event.response as {
            usage?: Parameters<typeof realtimeResponseCostMicroYen>[0];
            status?: string;
          };
          if (response.usage !== undefined)
            await this.deps.store.recordAiCost(realtimeResponseCostMicroYen(response.usage));
          if (response.status === 'failed') await this.deps.reportAnswerFailure(event.response);
        }
        this.responseActive = false;
        this.flushResponse();
        return;
      case 'error':
      case 'conversation.item.input_audio_transcription.failed':
        console.error(event.type, event.error);
        await this.deps.reportAnswerFailure(event.error);
        if (event.type === 'conversation.item.input_audio_transcription.failed') this.respond(this.currentQuestion());
        return;
      default:
        return;
    }
  }

  private async handleVisitorUtterance(text: string): Promise<void> {
    if (this.withdrawn) return;
    if (this.stage === 'recording_question') {
      const answer = parseYesNo(text);
      if (answer === null) return this.respond(recordingConsentQuestion);
      this.recordingConsent = answer;
      await this.deps.store.recordConsent('recording', answer);
      if (answer) {
        this.transcriptConsent = true;
        await this.deps.store.recordConsent('transcript', true);
        this.stage = 'question';
        this.respond(askForQuestion);
      } else {
        this.stage = 'transcript_question';
        this.respond(transcriptConsentQuestion);
      }
      return;
    }
    if (this.stage === 'transcript_question') {
      const answer = parseYesNo(text);
      if (answer === null) return this.respond(transcriptConsentQuestion);
      this.transcriptConsent = answer;
      await this.deps.store.recordConsent('transcript', answer);
      this.stage = 'question';
      this.respond(askForQuestion);
      return;
    }
    await this.storeTranscriptIfConsented('visitor', text);
    if (this.stage === 'contact') {
      const phone = containsPhoneNumber(text);
      if (phone !== null) {
        await this.deps.store.recordContactPhone(phone);
        this.respond(contactThanks);
      }
      return;
    }
    if (await this.deps.store.isAiSpendLimitReached()) {
      await this.handoff('monthly_ai_usage_limit', handoffSentence);
      return;
    }
    this.respond();
  }

  private async checkGrounding(argumentsJson: string, callId: string): Promise<void> {
    const args = JSON.parse(argumentsJson) as { knowledgeDocumentId?: unknown; isQuestion?: unknown };
    const grounded =
      args.isQuestion !== false &&
      typeof args.knowledgeDocumentId === 'string' &&
      this.deps.publishedKnowledgeIds.includes(args.knowledgeDocumentId);
    if (!this.ended)
      this.deps.realtime.send(
        JSON.stringify({
          type: 'conversation.item.create',
          item: { type: 'function_call_output', call_id: callId, output: JSON.stringify({ accepted: grounded }) },
        }),
      );
    if (grounded) {
      this.respondWithNone();
      return;
    }
    if (args.isQuestion === false) return;
    await this.handoff('ungrounded_answer', handoffSentence);
  }

  private async storeTranscriptIfConsented(speaker: 'visitor' | 'ai', text: string): Promise<void> {
    if (this.transcriptConsent !== true || this.withdrawn || text === '') return;
    await this.deps.store.appendTranscriptSegment({
      speaker,
      text,
      startOffsetMs: Math.max(0, Date.parse(this.deps.clock()) - this.startedAtMs),
    });
  }

  private async withdraw(): Promise<void> {
    this.withdrawn = true;
    this.recordingConsent = false;
    this.transcriptConsent = false;
    await this.deps.store.withdrawCallContent(this.deps.clock());
    this.stage = 'contact';
    this.respond(withdrawalSentence);
  }

  private async handoff(reason: HandoffReason, sentence: string): Promise<void> {
    this.stage = 'contact';
    await this.deps.store.recordHandoff(reason);
    this.respond(sentence);
  }

  private respond(instructions?: string): void {
    if (this.ended) return;
    this.pendingResponse = instructions === undefined ? { grounding: true } : { instructions };
    this.flushResponse();
  }

  private respondWithNone(): void {
    if (this.ended) return;
    this.pendingResponse = { none: true };
    this.flushResponse();
  }

  private currentQuestion(): string {
    if (this.stage === 'recording_question') return recordingConsentQuestion;
    if (this.stage === 'transcript_question') return transcriptConsentQuestion;
    return askForQuestion;
  }

  private flushResponse(): void {
    if (this.ended || this.responseActive || this.pendingResponse === null) return;
    const pending = this.pendingResponse;
    this.pendingResponse = null;
    this.responseActive = true;
    const response = pending.none
      ? { tool_choice: 'none' }
      : pending.grounding
        ? { tool_choice: { type: 'function', name: answerGroundingTool } }
        : {
            instructions: `次の文を一字も変えずに、そのまま読み上げてください。ほかには何も言わないでください。\n${pending.instructions}`,
            tool_choice: 'none',
          };
    this.deps.realtime.send(JSON.stringify({ type: 'response.create', response }));
  }

  private pushMedia(payload: string): void {
    this.outbound.push(JSON.stringify({ event: 'media', streamSid: this.streamSid, media: { payload } }));
  }
}
