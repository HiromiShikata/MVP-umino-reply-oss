import type {
  InquiryAssigneeCandidatesResponse,
  InquiryDetailResponse,
  InquiryListResponse,
  InquiryMessageDto,
  InquirySummary,
} from '../../../contract/v1/dto';
import {
  errorReportSchema,
  inquiryAssigneeUpdateSchema,
  inquiryHandoffUpdateSchema,
  inquiryListQuerySchema,
  inquiryMessageReplySchema,
} from '../../../contract/v1/schemas';
import type { MailPort } from '../../../domain/usecase/adapter-interface/MailPort';
import { inquiryAssigneeCandidateList } from '../../../domain/usecase/inquiry/InquiryAssigneeCandidateList';
import { inquiryAssigneeUpdate } from '../../../domain/usecase/inquiry/InquiryAssigneeUpdate';
import { inquiryDelete } from '../../../domain/usecase/inquiry/InquiryDelete';
import { inquiryHandoffUpdate } from '../../../domain/usecase/inquiry/InquiryHandoffUpdate';
import { inquiryList } from '../../../domain/usecase/inquiry/InquiryList';
import { inquiryMessageErrorReport } from '../../../domain/usecase/inquiry/InquiryMessageErrorReport';
import { inquiryMessageReply } from '../../../domain/usecase/inquiry/InquiryMessageReply';
import { inquiryRead } from '../../../domain/usecase/inquiry/InquiryRead';
import { d1OutboxMailPort } from '../../mail/D1OutboxMailPort';
import { d1AuditLogRepository } from '../../repository/d1/D1AuditLogRepository';
import { d1InquiryRepository } from '../../repository/d1/D1InquiryRepository';
import { d1OrganizationRepository } from '../../repository/d1/D1OrganizationRepository';
import { d1UserViewableOrganizationRepository } from '../../repository/d1/D1UserViewableOrganizationRepository';
import type { AppBindings } from './AppContext';
import { apiError } from './errorResponse';
import type { HandlerDependencies } from './handlerSupport';
import { parseJson } from './inquiryHandlersSupport';

type Handler = (c: import('hono').Context<AppBindings>) => Promise<Response>;

const summary = (row: {
  id: string;
  channel: 'web' | 'phone';
  status: InquirySummary['status'];
  createdAt: string;
  organizationId: string | null;
  organizationName: string | null;
  assigneeUserId: string | null;
  assigneeName: string | null;
  question: string;
  handoffReason: string | null;
}): InquirySummary => ({
  id: row.id,
  channel: row.channel,
  status: row.status,
  createdAt: row.createdAt,
  organizationId: row.organizationId,
  organizationName: row.organizationName,
  assignee:
    row.assigneeUserId === null ? null : { userId: row.assigneeUserId, displayName: row.assigneeName as string },
  question: row.question,
  handoffReason: row.handoffReason,
});

export const inquiryHandlers = (
  deps: HandlerDependencies & { readonly mailPort?: MailPort },
): Record<string, Handler> => {
  const repository = d1InquiryRepository(deps.sql);
  const common = {
    inquiryRepository: repository,
    organizationRepository: d1OrganizationRepository(deps.sql),
    userViewableOrganizationRepository: d1UserViewableOrganizationRepository(deps.sql),
  };
  const auditLogRepository = d1AuditLogRepository(deps.sql);
  const mailPort = deps.mailPort ?? d1OutboxMailPort({ sql: deps.sql, runtime: deps.runtime });
  const list = inquiryList(common);
  const read = inquiryRead(common);
  const reply = inquiryMessageReply({ ...common, runtime: deps.runtime, auditLogRepository, mailPort });
  const handoff = inquiryHandoffUpdate({ ...common, runtime: deps.runtime, auditLogRepository });
  const candidates = inquiryAssigneeCandidateList(common);
  const assignee = inquiryAssigneeUpdate({ ...common, runtime: deps.runtime, auditLogRepository });
  const errorReport = inquiryMessageErrorReport({ ...common, runtime: deps.runtime, auditLogRepository });
  const remove = inquiryDelete({
    ...common,
    runtime: deps.runtime,
    auditLogRepository,
    recordingFileStore: deps.recordings,
  });
  return {
    'inquiry.list': async (c) => {
      const session = c.get('session');
      if (session === null) return apiError(c, 'unauthenticated');
      const parsed = inquiryListQuerySchema.safeParse({
        status: c.req.query('status'),
        channel: c.req.query('channel'),
        assignee: c.req.query('assignee'),
        q: c.req.query('q'),
        limit: c.req.query('limit'),
        offset: c.req.query('offset'),
      });
      if (!parsed.success) return apiError(c, 'invalid_input');
      const result = await list({
        actor: session.actor,
        tenantId: c.req.param('tenantId') ?? '',
        channel: parsed.data.channel ?? null,
        assignee: parsed.data.assignee === 'all' ? null : (parsed.data.assignee ?? null),
        query: parsed.data.q?.trim() ? parsed.data.q.trim() : null,
        status: parsed.data.status ?? null,
      });
      const response: InquiryListResponse = {
        inquiries: result.inquiries.slice(parsed.data.offset, parsed.data.offset + parsed.data.limit).map(summary),
        total: result.inquiries.length,
        limit: parsed.data.limit,
        offset: parsed.data.offset,
        statusCounts: result.statusCounts as InquiryListResponse['statusCounts'],
      };
      return c.json(response, 200);
    },
    'inquiry.read': async (c) => {
      const session = c.get('session');
      if (session === null) return apiError(c, 'unauthenticated');
      const result = await read({
        actor: session.actor,
        tenantId: c.req.param('tenantId') ?? '',
        inquiryId: c.req.param('inquiryId') ?? '',
      });
      if (result === null) return apiError(c, 'not_found');
      const response: InquiryDetailResponse = {
        inquiry: summary(result.inquiry),
        messages: result.messages,
        handoff: result.handoff,
        call:
          result.call === null
            ? null
            : {
                startedAt: result.call.startedAt,
                endedAt: result.call.endedAt,
                recordingConsent: result.call.recordingConsent,
                transcriptConsent: result.call.transcriptConsent,
                hasRecording: result.call.recordingStorageKey !== null,
              },
      };
      return c.json(response, 200);
    },
    'inquiry.message.reply': async (c) => {
      const session = c.get('session');
      if (session === null) return apiError(c, 'unauthenticated');
      const body = await parseJson(c, inquiryMessageReplySchema);
      if (!body.ok) return body.response;
      const id = c.req.param('inquiryId') ?? '';
      const result = await reply({
        actor: session.actor,
        tenantId: c.req.param('tenantId') ?? '',
        inquiryId: id,
        body: body.value.body,
      });
      if (result === null) return apiError(c, 'not_found');
      const message: InquiryMessageDto = {
        id: result.id,
        sender: 'staff',
        body: body.value.body,
        createdAt: result.createdAt,
        citedKnowledgeDocuments: [],
      };
      return c.json({ message, mailed: result.mailed }, 201);
    },
    'inquiry.handoff.update': async (c) => {
      const session = c.get('session');
      if (session === null) return apiError(c, 'unauthenticated');
      const body = await parseJson(c, inquiryHandoffUpdateSchema);
      if (!body.ok) return body.response;
      const result = await handoff({
        actor: session.actor,
        tenantId: c.req.param('tenantId') ?? '',
        inquiryId: c.req.param('inquiryId') ?? '',
        status: body.value.status,
      });
      if (result === 'not_found') return apiError(c, 'not_found');
      if (result === 'conflict') return apiError(c, 'conflict');
      return c.body(null, 204);
    },
    'inquiry.assignee.candidates': async (c) => {
      const session = c.get('session');
      if (session === null) return apiError(c, 'unauthenticated');
      const result = await candidates({
        actor: session.actor,
        tenantId: c.req.param('tenantId') ?? '',
        inquiryId: c.req.param('inquiryId') ?? '',
      });
      if (result === null) return apiError(c, 'not_found');
      const response: InquiryAssigneeCandidatesResponse = { candidates: result };
      return c.json(response, 200);
    },
    'inquiry.assignee.update': async (c) => {
      const session = c.get('session');
      if (session === null) return apiError(c, 'unauthenticated');
      const body = await parseJson(c, inquiryAssigneeUpdateSchema);
      if (!body.ok) return body.response;
      const result = await assignee({
        actor: session.actor,
        tenantId: c.req.param('tenantId') ?? '',
        inquiryId: c.req.param('inquiryId') ?? '',
        assigneeUserId: body.value.assigneeUserId,
      });
      if (result === 'not_found') return apiError(c, 'not_found');
      if (result === 'invalid_input') return apiError(c, 'invalid_input');
      return c.body(null, 204);
    },
    'inquiry.message.errorReport': async (c) => {
      const session = c.get('session');
      if (session === null) return apiError(c, 'unauthenticated');
      const body = await parseJson(c, errorReportSchema);
      if (!body.ok) return body.response;
      const result = await errorReport({
        actor: session.actor,
        tenantId: c.req.param('tenantId') ?? '',
        inquiryId: c.req.param('inquiryId') ?? '',
        messageId: c.req.param('messageId') ?? '',
        reason: body.value.reason,
      });
      if (!result) return apiError(c, 'not_found');
      return c.body(null, 204);
    },
    'inquiry.delete': async (c) => {
      const session = c.get('session');
      if (session === null) return apiError(c, 'unauthenticated');
      const result = await remove({
        actor: session.actor,
        tenantId: c.req.param('tenantId') ?? '',
        inquiryId: c.req.param('inquiryId') ?? '',
      });
      if (result.kind === 'notFound') return apiError(c, 'not_found');
      if (result.kind === 'recordingDeletionFailed') {
        console.error(result.cause);
        return apiError(c, 'conflict', '問い合わせの録音を削除できませんでした。');
      }
      return c.body(null, 204);
    },
  };
};
