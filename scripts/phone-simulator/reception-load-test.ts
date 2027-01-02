import { performance } from 'node:perf_hooks';
import type { RealtimeConnection } from '../../src/adapter/endpoint/phone/InquiryCallSession';
import {
  InquiryReceptionSession,
  type InquiryReceptionStore,
} from '../../src/adapter/endpoint/phone/InquiryReceptionSession';
import type { ReceptionIntakeAnswers } from '../../src/domain/policy/ReceptionIntake';

export const receptionLoadGreetingLimitMs = 2000;
export const receptionLoadTimeLimitMs = 60_000;

export interface ReceptionLoadResult {
  readonly callCount: number;
  readonly maxGreetingLatencyMs: number;
  readonly elapsedMs: number;
  readonly mixedCallIds: readonly string[];
}

const instructionMarker = '\n';

class SimulatedRealtime implements RealtimeConnection {
  readonly spoken: string[] = [];
  private readonly handlers: Array<(event: string) => void> = [];
  send(event: string): void {
    const parsed = JSON.parse(event) as { type?: string; response?: { instructions?: string } };
    if (parsed.type !== 'response.create' || parsed.response?.instructions === undefined) return;
    const text = parsed.response.instructions.slice(parsed.response.instructions.indexOf(instructionMarker) + 1);
    this.spoken.push(text);
    setImmediate(() => this.emit({ type: 'response.done', response: {} }));
  }
  onEvent(handler: (event: string) => void): void {
    this.handlers.push(handler);
  }
  close(): void {
    this.handlers.length = 0;
  }
  emit(event: Record<string, unknown>): void {
    for (const handler of this.handlers) handler(JSON.stringify(event));
  }
  belongsTo(companyName: string): boolean {
    return this.spoken.every((text) => (text.match(/Company \d+/g) ?? []).every((name) => name === companyName));
  }
}

class InMemoryReceptionStore implements InquiryReceptionStore {
  async recordConsent(): Promise<void> {}
  async appendTranscriptSegment(): Promise<void> {}
  appendRecordingAudio(): void {}
  recordReceivedAudio(): void {}
  async recordAiCost(): Promise<void> {}
  async saveReception(_answers: ReceptionIntakeAnswers): Promise<void> {}
  async endCall(): Promise<void> {}
  async isAiSpendLimitReached(): Promise<boolean> {
    return false;
  }
  async recordHandoff(): Promise<void> {}
  async recordContactPhone(): Promise<void> {}
  async withdrawCallContent(): Promise<void> {}
}

const runOneCall = async (index: number) => {
  const companyName = `Company ${index}`;
  const realtime = new SimulatedRealtime();
  const session = new InquiryReceptionSession({
    realtime,
    store: new InMemoryReceptionStore(),
    clock: () => new Date().toISOString(),
    companyName,
    greetingPrefix: 'お電話ありがとうございます。',
    callerPhoneNumber: null,
    recordingMode: 'announce_recording',
    tenantId: 'load-tenant',
    inquiryCallId: `load-call-${index}`,
    reportAnswerFailure: async () => {},
    callEndedNotifier: { notify: async () => {} },
  });
  const startedAt = performance.now();
  await session.handleSocketMessage(JSON.stringify({ event: 'start', start: { streamSid: `MZ${index}` } }));
  const greetingLatencyMs = performance.now() - startedAt;
  const greeting = realtime.spoken[0] ?? '';
  return {
    companyName,
    greetingLatencyMs,
    greeting,
    mixed: !realtime.belongsTo(companyName) || !greeting.includes(companyName),
  };
};

export const runReceptionLoadTest = async (callCount: number): Promise<ReceptionLoadResult> => {
  const startedAt = performance.now();
  const results = await Promise.all(Array.from({ length: callCount }, (_, index) => runOneCall(index)));
  return {
    callCount,
    maxGreetingLatencyMs: Math.max(...results.map((result) => result.greetingLatencyMs)),
    elapsedMs: performance.now() - startedAt,
    mixedCallIds: results.filter((result) => result.mixed).map((result) => result.companyName),
  };
};

const main = async (): Promise<void> => {
  const result = await runReceptionLoadTest(30);
  const passed =
    result.maxGreetingLatencyMs <= receptionLoadGreetingLimitMs &&
    result.elapsedMs <= receptionLoadTimeLimitMs &&
    result.mixedCallIds.length === 0;
  process.stdout.write(`${JSON.stringify({ ...result, passed })}\n`);
  if (!passed) process.exitCode = 1;
};

if (process.argv[1] !== undefined && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  void main();
}
