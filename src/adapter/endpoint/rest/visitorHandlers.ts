import type { Context } from 'hono';
import { type SSEStreamingApi, streamSSE } from 'hono/streaming';
import type { z } from 'zod';
import type {
  VisitorAnswerDeltaEvent,
  VisitorAnswerFinishedEvent,
  VisitorHandoffRequest,
  VisitorInquiryReadResponse,
  VisitorInquiryStartedEvent,
  VisitorMessageRequest,
  VisitorMessageView,
} from '../../../contract/v1/dto';
import { visitorHandoffSchema, visitorInquiryCreateSchema, visitorMessageSchema } from '../../../contract/v1/schemas';
import type { AnswerEnginePort } from '../../../domain/usecase/adapter-interface/AnswerEnginePort';
import type { InquiryHandoffNotifier } from '../../../domain/usecase/adapter-interface/InquiryHandoffNotifier';
import type { RuntimePort } from '../../../domain/usecase/adapter-interface/RuntimePort';
import type { InquiryAnswerEvent, InquiryAnswerMessage } from '../../../domain/usecase/answer/InquiryAnswerGenerate';
import { inquiryVisitorHandoffCreate } from '../../../domain/usecase/visitor/InquiryVisitorHandoffCreate';
import { inquiryVisitorMessageSend } from '../../../domain/usecase/visitor/InquiryVisitorMessageSend';
import { inquiryVisitorRead } from '../../../domain/usecase/visitor/InquiryVisitorRead';
import { inquiryVisitorStart } from '../../../domain/usecase/visitor/InquiryVisitorStart';
import { webWidgetRead } from '../../../domain/usecase/visitor/WebWidgetRead';
import { d1AnswerUsageRepository } from '../../repository/d1/D1AnswerUsageRepository';
import { d1BotProfileRepository } from '../../repository/d1/D1BotProfileRepository';
import { d1KnowledgeDocumentRepository } from '../../repository/d1/D1KnowledgeDocumentRepository';
import { d1TenantRepository } from '../../repository/d1/D1TenantRepository';
import { d1VisitorInquiryRepository } from '../../repository/d1/D1VisitorInquiryRepository';
import { d1VisitorRequestRepository } from '../../repository/d1/D1VisitorRequestRepository';
import { d1WebWidgetRepository } from '../../repository/d1/D1WebWidgetRepository';
import type { SqlClient } from '../../repository/SqlClient';
import type { AppBindings } from './AppContext';
import { apiError, respondUseCaseError } from './errorResponse';

export interface VisitorHandlerOptions {
  readonly sql: SqlClient;
  readonly runtime: RuntimePort;
  readonly answerEngine: AnswerEnginePort;
  readonly visitorRequestsPerMinute: number;
  readonly inquiryHandoffNotifier: InquiryHandoffNotifier;
}

type Handler = (c: Context<AppBindings>) => Promise<Response>;

const PARENT_ORIGIN_HEADER = 'x-parent-origin';
const VISITOR_TOKEN_HEADER = 'x-visitor-token';

export const visitorHandlers = (options: VisitorHandlerOptions): Record<string, Handler> => {
  const { sql, runtime } = options;
  const deps = {
    webWidgetRepository: d1WebWidgetRepository(sql),
    tenantRepository: d1TenantRepository(sql),
    inquiryRepository: d1VisitorInquiryRepository(sql),
    knowledgeDocumentRepository: d1KnowledgeDocumentRepository(sql),
    answerUsageRepository: d1AnswerUsageRepository(sql),
    botProfileRepository: d1BotProfileRepository(sql),
    visitorRequestRepository: d1VisitorRequestRepository(sql),
    answerEngine: options.answerEngine,
    runtime,
    limitPerMinute: options.visitorRequestsPerMinute,
    inquiryHandoffNotifier: options.inquiryHandoffNotifier,
  };

  const sourceKeyOf = (c: Context<AppBindings>): Promise<string> =>
    runtime.hashSecret(c.req.header('cf-connecting-ip') ?? 'local');

  return {
    'visitor.widget.read': async (c) => {
      const result = await webWidgetRead(deps)(
        c.req.param('siteCode') ?? '',
        c.req.header(PARENT_ORIGIN_HEADER) ?? null,
      );
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      return c.json(result.value, 200);
    },

    'visitor.inquiry.create': async (c) => {
      const body = await readBody(c, visitorInquiryCreateSchema);
      if (body === null) {
        return apiError(c, 'invalid_input');
      }
      const started = await inquiryVisitorStart(deps)({
        siteCode: c.req.param('siteCode') ?? '',
        parentOrigin: c.req.header(PARENT_ORIGIN_HEADER) ?? null,
        sourceKey: await sourceKeyOf(c),
        question: body.question,
      });
      if (!started.ok) {
        return respondUseCaseError(c, started.error);
      }
      const startedEvent: VisitorInquiryStartedEvent = {
        inquiryId: started.value.inquiryId,
        visitorToken: started.value.visitorToken,
      };
      return answerStream(c, async (stream) => writeEvent(stream, 'inquiry', startedEvent), started.value.events);
    },

    'visitor.inquiry.read': async (c) => {
      const result = await inquiryVisitorRead(deps)({
        inquiryId: c.req.param('inquiryId') ?? '',
        visitorToken: c.req.header(VISITOR_TOKEN_HEADER) ?? null,
        parentOrigin: c.req.header(PARENT_ORIGIN_HEADER) ?? null,
      });
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      const response: VisitorInquiryReadResponse = result.value;
      return c.json(response, 200);
    },

    'visitor.message.create': async (c) => {
      const body: VisitorMessageRequest | null = await readBody(c, visitorMessageSchema);
      if (body === null) {
        return apiError(c, 'invalid_input');
      }
      const sent = await inquiryVisitorMessageSend(deps)({
        inquiryId: c.req.param('inquiryId') ?? '',
        visitorToken: body.visitorToken,
        parentOrigin: c.req.header(PARENT_ORIGIN_HEADER) ?? null,
        sourceKey: await sourceKeyOf(c),
        question: body.question,
      });
      if (!sent.ok) {
        return respondUseCaseError(c, sent.error);
      }
      return answerStream(c, async () => undefined, sent.value);
    },

    'visitor.handoff.create': async (c) => {
      const body: VisitorHandoffRequest | null = await readBody(c, visitorHandoffSchema);
      if (body === null) {
        return apiError(c, 'invalid_input');
      }
      const result = await inquiryVisitorHandoffCreate(deps)({
        inquiryId: c.req.param('inquiryId') ?? '',
        visitorToken: body.visitorToken,
        parentOrigin: c.req.header(PARENT_ORIGIN_HEADER) ?? null,
        contact: { name: body.contactName, contact: body.contact ?? null },
      });
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      return c.body(null, 204);
    },
  };
};

const readBody = async <T>(c: Context<AppBindings>, schema: z.ZodType<T>): Promise<T | null> => {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    return null;
  }
  const parsed = schema.safeParse(raw);
  return parsed.success ? parsed.data : null;
};

const writeEvent = (stream: SSEStreamingApi, event: string, data: unknown): Promise<void> =>
  stream.writeSSE({ event, data: JSON.stringify(data) });

const answerStream = (
  c: Context<AppBindings>,
  prefix: (stream: SSEStreamingApi) => Promise<void>,
  events: AsyncGenerator<InquiryAnswerEvent, void, void>,
): Response =>
  streamSSE(c, async (stream) => {
    await prefix(stream);
    try {
      for await (const event of events) {
        if (event.kind === 'answer-delta') {
          const delta: VisitorAnswerDeltaEvent = { text: event.text };
          await writeEvent(stream, 'answer-delta', delta);
        } else {
          const finished: VisitorAnswerFinishedEvent = {
            message: toMessageView(event.message),
            handedOff: event.message.handedOff,
          };
          await writeEvent(stream, 'answer-finished', finished);
        }
      }
    } catch (error) {
      console.error(`answer stream failed: ${error instanceof Error ? error.message : String(error)}`);
      await writeEvent(stream, 'error', { code: 'answer_failed' });
    }
  });

const toMessageView = (message: InquiryAnswerMessage): VisitorMessageView => ({
  id: message.id,
  sender: 'ai',
  body: message.body,
  createdAt: message.createdAt,
  citedKnowledgeTitles: [...message.citedKnowledgeTitles],
});
