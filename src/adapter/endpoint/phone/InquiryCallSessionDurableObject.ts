import { isWithinReceptionHours } from '../../../domain/policy/ReceptionHours';
import { webCryptoRuntime } from '../../crypto/WebCryptoRuntime';
import {
  buildRealtimeSessionUpdate,
  connectOpenAiRealtime,
  knowledgeInstructions,
  OpenAiRealtimeConnection,
} from '../../realtime/OpenAiRealtimeConnection';
import { d1BotProfileRepository } from '../../repository/d1/D1BotProfileRepository';
import { d1PhoneLineRepository } from '../../repository/d1/D1PhoneLineRepository';
import { d1PublishedKnowledgeRepository } from '../../repository/d1/D1PublishedKnowledgeRepository';
import { d1SqlClient } from '../../repository/d1/D1SqlClient';
import { d1TenantSettingsRepository } from '../../repository/d1/D1TenantSettingsRepository';
import { r2RecordingFileStore } from '../../repository/r2/R2RecordingFileStore';
import { createD1InquiryCallStore } from './D1InquiryCallStore';
import { greetingFor, InquiryCallSession, recordingQuestion, transcriptQuestion } from './InquiryCallSession';
import { parseMediaStreamPath } from './mediaStreamToken';
import { DEFAULT_OPENAI_BASE_URL, DEFAULT_REALTIME_MODEL, type PhoneEnv } from './PhoneEnv';
import { phoneAnswerFailureReporter } from './phoneAnswerFailureReport';
import { phoneHandoffNotifier } from './phoneHandoffNotifier';

export class InquiryCallSessionDurableObject {
  constructor(
    _state: DurableObjectState,
    private readonly env: PhoneEnv,
  ) {}

  async fetch(request: Request): Promise<Response> {
    if (!this.env.PUBLIC_BASE_URL) throw new Error('PUBLIC_BASE_URL is required');
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
      return new Response('WebSocket upgrade required', { status: 426 });
    const mediaPath = parseMediaStreamPath(new URL(request.url).pathname);
    if (mediaPath === null) return new Response('invalid media stream path', { status: 400 });
    const { inquiryId } = mediaPath;

    const sql = d1SqlClient(this.env.DB);
    const runtime = webCryptoRuntime();
    const reportAnswerFailure = phoneAnswerFailureReporter({ sql, runtime });
    const line = await d1PhoneLineRepository(sql).findByInquiryId(inquiryId);
    if (line === null) return new Response('unknown inquiry', { status: 404 });
    const settings = await d1PhoneLineRepository(sql).findByTenant(line.tenantId);
    const profile = await d1BotProfileRepository(sql).findByTenantId(line.tenantId);
    const tenant = await d1TenantSettingsRepository(sql).findByTenant(line.tenantId);
    if (tenant === null) return new Response('unknown tenant', { status: 404 });
    const documents = await d1PublishedKnowledgeRepository(sql).listPublished(line.tenantId);

    let realtimeSocket: Awaited<ReturnType<typeof connectOpenAiRealtime>>;
    try {
      realtimeSocket = await connectOpenAiRealtime({
        baseUrl: this.env.OPENAI_BASE_URL ?? DEFAULT_OPENAI_BASE_URL,
        model: this.env.OPENAI_REALTIME_MODEL ?? DEFAULT_REALTIME_MODEL,
        apiKey: this.env.OPENAI_API_KEY,
      });
    } catch (error) {
      await reportAnswerFailure(error);
      return new Response('Bad Gateway', { status: 502 });
    }
    const realtime = new OpenAiRealtimeConnection({ socket: realtimeSocket });
    realtime.send(buildRealtimeSessionUpdate({ instructions: knowledgeInstructions(documents) }));

    const clock = () => new Date().toISOString();
    const store = createD1InquiryCallStore({
      sql,
      recordings: r2RecordingFileStore(this.env.RECORDINGS),
      tenantId: line.tenantId,
      inquiryId,
      clock,
      newId: () => crypto.randomUUID(),
      handoffNotifier: phoneHandoffNotifier({
        sql,
        runtime,
        publicBaseUrl: this.env.PUBLIC_BASE_URL,
      }),
    });
    const companyName = profile?.companyName ?? tenant.companyName;
    const session = new InquiryCallSession({
      realtime,
      store,
      clock,
      isReceptionOpen: (utcIso) => isWithinReceptionHours(utcIso, line.receptionHours),
      outOfHoursGuidance: line.outOfHoursGuidance,
      publishedKnowledgeIds: documents.map((document) => document.id),
      reportAnswerFailure,
      companyName,
      texts: {
        greeting: settings?.greetingText || greetingFor(companyName),
        recordingQuestion: settings?.recordingConsentText || recordingQuestion,
        transcriptQuestion: settings?.transcriptConsentText || transcriptQuestion,
      },
    });

    const pair = new WebSocketPair();
    const caller = pair[1];
    caller.accept();
    caller.addEventListener('message', (event) => {
      const raw = String(event.data);
      const isStop = (JSON.parse(raw) as { event?: string }).event === 'stop';
      void session.handleSocketMessage(raw).then((messages) => {
        for (const message of messages) caller.send(message);
        if (isStop) caller.close();
      });
    });
    caller.addEventListener('close', () => {
      void session.handleSocketMessage(JSON.stringify({ event: 'stop' }));
    });
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
}
