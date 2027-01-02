import { selectAnswerableDocuments } from '../../../domain/entity/caller-company/CallerAnswerScope';
import { toE164PhoneNumber } from '../../../domain/entity/caller-company/PhoneNumberE164';
import { phoneReceptionStateOf } from '../../../domain/entity/service-release/PhoneReceptionState';
import { effectivePhoneLineModes } from '../../../domain/policy/PhoneLineModeSelection';
import { isWithinReceptionHours } from '../../../domain/policy/ReceptionHours';
import type { CallEndedNotifier } from '../../../domain/usecase/adapter-interface/CallEndedNotifier';
import { callerAnswerableKnowledgeList } from '../../../domain/usecase/caller-company/CallerAnswerableKnowledgeList';
import { webCryptoRuntime } from '../../crypto/WebCryptoRuntime';
import {
  buildRealtimeSessionUpdate,
  connectOpenAiRealtime,
  knowledgeInstructions,
  OpenAiRealtimeConnection,
} from '../../realtime/OpenAiRealtimeConnection';
import { d1BotProfileRepository } from '../../repository/d1/D1BotProfileRepository';
import { d1CallerCompanyRepository } from '../../repository/d1/D1CallerCompanyRepository';
import { d1IndustryRepository } from '../../repository/d1/D1IndustryRepository';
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
    const knowledgeRepository = d1KnowledgeDocumentRepository(sql);
    const callerCompanyRepository = d1CallerCompanyRepository(sql);
    const industryRepository = d1IndustryRepository(sql);
    const released = phoneReceptionStateOf(this.env.PHONE_RECEPTION_STATE ?? null) === 'released';
    const registeredCompanies = await callerCompanyRepository.listByTenant(line.tenantId);
    const answerableDeps = {
      knowledgeDocumentRepository: {
        listPublished: async (tenantId: string) =>
          (await knowledgeRepository.listByTenant(tenantId))
            .filter((document) => document.status === 'published')
            .map((document) => ({ ...document, audience: document.answerAudience ?? { kind: 'everyone' as const } })),
      },
      callerAnswerScope: (input: {
        tenantId: string;
        callerPhoneNumber: string | null;
        claimedIndustryId: string | null;
        documents: readonly {
          id: string;
          tenantId: string;
          title: string;
          body: string;
          audience?: Parameters<typeof selectAnswerableDocuments>[0]['documents'][number]['audience'];
        }[];
      }) => {
        return selectAnswerableDocuments({
          ...input,
          callerPhoneNumber: input.callerPhoneNumber === null ? null : toE164PhoneNumber(input.callerPhoneNumber),
          documents: input.documents.map((document) => ({
            ...document,
            audience: document.audience ?? { kind: 'everyone' as const },
          })),
          registeredCallerPhoneNumbers: registeredCompanies.flatMap((company) =>
            company.phoneNumbers.map((phoneNumber) => ({
              tenantId: company.tenantId,
              callerCompanyId: company.id,
              industryId: company.industryId,
              phoneNumber: phoneNumber as never,
            })),
          ),
        });
      },
    };
    const documents = released
      ? await callerAnswerableKnowledgeList(answerableDeps)({
          tenantId: line.tenantId,
          callerPhoneNumber,
          claimedIndustryId: null,
        })
      : await d1PublishedKnowledgeRepository(sql).listPublished(line.tenantId);
    const publishedForClaims = released
      ? await answerableDeps.knowledgeDocumentRepository.listPublished(line.tenantId)
      : [];
    const industries = await industryRepository.listByTenant(line.tenantId);
    const claimedIndustries = industries
      .filter((industry) =>
        publishedForClaims.some(
          (document) =>
            document.audience.kind === 'industries' &&
            document.audience.answersToClaimedIndustry &&
            document.audience.industryIds.includes(industry.id),
        ),
      )
      .map((industry) => industry.name);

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
    realtime.send(buildRealtimeSessionUpdate({ instructions: knowledgeInstructions(documents), claimedIndustries }));
    const session = new InquiryCallSession({
      realtime,
      store: createD1InquiryCallStore(storeDeps),
      clock,
      isReceptionOpen: (utcIso) => isWithinReceptionHours(utcIso, line.receptionHours),
      outOfHoursGuidance: line.outOfHoursGuidance,
      publishedKnowledgeIds: documents.map((document) => document.id),
      knowledgeInstructions,
      industryClaim:
        claimedIndustries.length > 0
          ? {
              answerableDocuments: async (industryName) => {
                const industry = industries.find((value) => value.name === industryName);
                if (!industry) return [];
                return callerAnswerableKnowledgeList(answerableDeps)({
                  tenantId: line.tenantId,
                  callerPhoneNumber,
                  claimedIndustryId: industry.id,
                });
              },
            }
          : undefined,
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
