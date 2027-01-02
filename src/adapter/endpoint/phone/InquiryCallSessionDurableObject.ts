import { selectAnswerableDocuments } from '../../../domain/entity/caller-company/CallerAnswerScope';
import { type E164PhoneNumber, toE164PhoneNumber } from '../../../domain/entity/caller-company/PhoneNumberE164';
import { phoneReceptionStateOf } from '../../../domain/entity/service-release/PhoneReceptionState';
import { effectivePhoneLineModes } from '../../../domain/policy/PhoneLineModeSelection';
import { isWithinReceptionHours } from '../../../domain/policy/ReceptionHours';
import type { CallEndedNotifier } from '../../../domain/usecase/adapter-interface/CallEndedNotifier';
import { webCryptoRuntime } from '../../crypto/WebCryptoRuntime';
import {
  buildRealtimeSessionUpdate,
  connectOpenAiRealtime,
  knowledgeInstructions,
  OpenAiRealtimeConnection,
} from '../../realtime/OpenAiRealtimeConnection';
import { d1BotProfileRepository } from '../../repository/d1/D1BotProfileRepository';
import { d1InquiryCallRepository } from '../../repository/d1/D1InquiryCallRepository';
import { d1KnowledgeDocumentRepository } from '../../repository/d1/D1KnowledgeDocumentRepository';
import { d1PhoneLineRepository } from '../../repository/d1/D1PhoneLineRepository';
import { d1PublishedKnowledgeRepository } from '../../repository/d1/D1PublishedKnowledgeRepository';
import { d1SqlClient } from '../../repository/d1/D1SqlClient';
import { d1TenantSettingsRepository } from '../../repository/d1/D1TenantSettingsRepository';
import { r2RecordingFileStore } from '../../repository/r2/R2RecordingFileStore';
import { createD1InquiryCallStore } from './D1InquiryCallStore';
import { createD1InquiryReceptionStore } from './D1InquiryReceptionStore';
import { greeting, InquiryCallSession } from './InquiryCallSession';
import { InquiryReceptionSession, listenOnlyInstructions } from './InquiryReceptionSession';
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
    const callerPhoneNumber = await d1InquiryCallRepository(sql).findCallerPhoneNumber(inquiryId);
    const registeredCallerPhoneNumbers = await sql.all<{
      tenant_id: string;
      caller_company_id: string;
      industry_id: string | null;
      phone_number: string;
    }>(
      'SELECT p.tenant_id, p.caller_company_id, c.industry_id, p.phone_number FROM caller_company_phone_numbers p JOIN caller_companies c ON c.id = p.caller_company_id WHERE p.tenant_id = ?',
      [line.tenantId],
    );
    const publishedDocuments = (await d1KnowledgeDocumentRepository(sql).listByTenant(line.tenantId))
      .filter((document) => document.status === 'published')
      .map((document) => ({
        ...document,
        audience: document.answerAudience ?? { kind: 'everyone' as const },
      }));
    const documents =
      phoneReceptionStateOf(this.env.PHONE_RECEPTION_STATE ?? null) === 'released'
        ? publishedDocuments.filter((document) =>
            selectAnswerableDocuments({
              tenantId: line.tenantId,
              callerPhoneNumber: callerPhoneNumber === null ? null : toE164PhoneNumber(callerPhoneNumber),
              claimedIndustryId: null,
              registeredCallerPhoneNumbers: registeredCallerPhoneNumbers.map((number) => ({
                tenantId: number.tenant_id,
                callerCompanyId: number.caller_company_id,
                industryId: number.industry_id,
                phoneNumber: number.phone_number as E164PhoneNumber,
              })),
              documents: publishedDocuments,
            }).some((selected) => selected.id === document.id),
          )
        : await d1PublishedKnowledgeRepository(sql).listPublished(line.tenantId);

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
    const modes = effectivePhoneLineModes(phoneReceptionStateOf(this.env.PHONE_RECEPTION_STATE ?? null), line);
    const companyName = profile?.companyName ?? tenant.companyName;
    const clock = () => new Date().toISOString();
    const storeDeps = {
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
    };
    if (modes.receptionMode === 'listen_only') {
      realtime.send(buildRealtimeSessionUpdate({ instructions: listenOnlyInstructions }));
      const receptionSession = new InquiryReceptionSession({
        realtime,
        store: createD1InquiryReceptionStore(storeDeps),
        clock,
        companyName,
        greetingPrefix: greeting,
        callerPhoneNumber: await d1InquiryCallRepository(sql).findCallerPhoneNumber(inquiryId),
        recordingMode: modes.recordingMode,
        tenantId: line.tenantId,
        inquiryCallId: inquiryId,
        reportAnswerFailure,
        callEndedNotifier: noopCallEndedNotifier,
      });
      return this.acceptCaller(receptionSession, () => receptionSession.isFinished);
    }
    realtime.send(buildRealtimeSessionUpdate({ instructions: knowledgeInstructions(documents) }));
    const session = new InquiryCallSession({
      realtime,
      store: createD1InquiryCallStore(storeDeps),
      clock,
      isReceptionOpen: (utcIso) => isWithinReceptionHours(utcIso, line.receptionHours),
      outOfHoursGuidance: line.outOfHoursGuidance,
      publishedKnowledgeIds: documents.map((document) => document.id),
      reportAnswerFailure,
      recordingMode: modes.recordingMode,
      texts: {
        greeting:
          modes.recordingMode === 'announce_recording'
            ? `${greeting}${companyName}です。`
            : settings?.greetingText || `${greeting}${companyName}です。`,
      },
    });
    return this.acceptCaller(session, () => false);
  }

  private acceptCaller(
    session: { handleSocketMessage(raw: string): Promise<string[]> },
    isDone: () => boolean,
  ): Response {
    const pair = new WebSocketPair();
    const caller = pair[1];
    caller.accept();
    caller.addEventListener('message', (event) => {
      const raw = String(event.data);
      const isStop = (JSON.parse(raw) as { event?: string }).event === 'stop';
      void session.handleSocketMessage(raw).then((messages) => {
        for (const message of messages) caller.send(message);
        if (isStop || isDone()) caller.close();
      });
    });
    caller.addEventListener('close', () => {
      void session.handleSocketMessage(JSON.stringify({ event: 'stop' }));
    });
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
}

const noopCallEndedNotifier: CallEndedNotifier = {
  notify: () => Promise.resolve(),
};
