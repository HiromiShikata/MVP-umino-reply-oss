import type {
  KnowledgeDocumentListResponse,
  KnowledgeDocumentSummary,
  KnowledgeDocumentWriteRequest,
} from '../../../contract/v1/dto';
import { knowledgeDocumentWriteSchema } from '../../../contract/v1/schemas';
import type { KnowledgeDocument } from '../../../domain/entity/knowledge-document/KnowledgeDocument';
import { knowledgeDocumentCreate } from '../../../domain/usecase/knowledge-document/KnowledgeDocumentCreate';
import { knowledgeDocumentList } from '../../../domain/usecase/knowledge-document/KnowledgeDocumentList';
import { knowledgeDocumentRead } from '../../../domain/usecase/knowledge-document/KnowledgeDocumentRead';
import { knowledgeDocumentStatusChange } from '../../../domain/usecase/knowledge-document/KnowledgeDocumentStatusChange';
import { knowledgeDocumentUpdate } from '../../../domain/usecase/knowledge-document/KnowledgeDocumentUpdate';
import { d1KnowledgeDocumentRepository } from '../../repository/d1/D1KnowledgeDocumentRepository';
import { d1OrganizationRepository } from '../../repository/d1/D1OrganizationRepository';
import { d1UserViewableOrganizationRepository } from '../../repository/d1/D1UserViewableOrganizationRepository';
import { apiError, respondUseCaseError } from './errorResponse';
import { type HandlerDependencies, type HandlerMap, parseJson } from './handlerSupport';

const toSummary = (document: KnowledgeDocument): KnowledgeDocumentSummary => ({
  id: document.id,
  title: document.title,
  body: document.body,
  sourceUrl: document.sourceUrl,
  status: document.status,
  organizationId: document.organizationId,
  updatedAt: document.updatedAt,
  answerAudience: document.answerAudience ?? { kind: 'everyone' },
});

export const knowledgeDocumentHandlers = ({ sql, runtime, phoneReceptionState }: HandlerDependencies): HandlerMap => {
  const knowledgeDocumentRepository = d1KnowledgeDocumentRepository(sql);
  const scopeDeps = {
    organizationRepository: d1OrganizationRepository(sql),
    userViewableOrganizationRepository: d1UserViewableOrganizationRepository(sql),
  };
  const deps = { ...scopeDeps, knowledgeDocumentRepository, runtime };

  return {
    'knowledge.list': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const documents = await knowledgeDocumentList({ ...scopeDeps, knowledgeDocumentRepository })(
        session.actor,
        c.req.param('tenantId') ?? '',
      );
      const response: KnowledgeDocumentListResponse = { knowledgeDocuments: documents.map(toSummary) };
      return c.json(response, 200);
    },
    'knowledge.create': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const body = await parseJson(c, knowledgeDocumentWriteSchema);
      if (!body.ok) {
        return body.response;
      }
      const input: KnowledgeDocumentWriteRequest = body.value;
      const audience = phoneReceptionState === 'released' ? input.answerAudience : undefined;
      if (audience && audience.kind !== 'everyone') {
        const ids = audience.kind === 'caller_companies' ? audience.callerCompanyIds : audience.industryIds;
        if (ids.length === 0) return apiError(c, 'invalid_input');
        const table = audience.kind === 'caller_companies' ? 'caller_companies' : 'industries';
        const rows = await sql.all<{ id: string }>(
          `SELECT id FROM ${table} WHERE tenant_id = ? AND id IN (${ids.map(() => '?').join(',')})`,
          [c.req.param('tenantId') ?? '', ...ids],
        );
        if (rows.length !== ids.length) return apiError(c, 'invalid_input');
      }
      const result = await knowledgeDocumentCreate(deps)(session.actor, c.req.param('tenantId') ?? '', {
        ...input,
        answerAudience: audience,
      });
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      if (audience && JSON.stringify(audience) !== JSON.stringify({ kind: 'everyone' })) {
        await sql.run(
          'INSERT INTO audit_logs (id, tenant_id, actor_user_id, action, target_type, target_id, result, occurred_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [
            runtime.newId(),
            c.req.param('tenantId') ?? null,
            session.actor.userId,
            'knowledge.audience.change',
            'knowledgeDocument',
            result.value.id,
            'success',
            runtime.nowIso(),
          ],
        );
      }
      return c.json(toSummary(result.value), 201);
    },
    'knowledge.read': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const result = await knowledgeDocumentRead(deps)(
        session.actor,
        c.req.param('tenantId') ?? '',
        c.req.param('knowledgeDocumentId') ?? '',
      );
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      return c.json(toSummary(result.value), 200);
    },
    'knowledge.update': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const body = await parseJson(c, knowledgeDocumentWriteSchema);
      if (!body.ok) {
        return body.response;
      }
      const input: KnowledgeDocumentWriteRequest = body.value;
      const audience = phoneReceptionState === 'released' ? input.answerAudience : undefined;
      const currentDocument = await knowledgeDocumentRepository.findById(c.req.param('tenantId') ?? '', c.req.param('knowledgeDocumentId') ?? '');
      const previousAudience = currentDocument?.answerAudience ?? { kind: 'everyone' as const };
      if (audience && audience.kind !== 'everyone' && JSON.stringify(audience) !== JSON.stringify(previousAudience)) {
        const ids = audience.kind === 'caller_companies' ? audience.callerCompanyIds : audience.industryIds;
        if (ids.length === 0) return apiError(c, 'invalid_input');
        const table = audience.kind === 'caller_companies' ? 'caller_companies' : 'industries';
        const rows = await sql.all<{ id: string }>(
          `SELECT id FROM ${table} WHERE tenant_id = ? AND id IN (${ids.map(() => '?').join(',')})`,
          [c.req.param('tenantId') ?? '', ...ids],
        );
        if (rows.length !== ids.length) return apiError(c, 'invalid_input');
      }
      const result = await knowledgeDocumentUpdate(deps)(
        session.actor,
        c.req.param('tenantId') ?? '',
        c.req.param('knowledgeDocumentId') ?? '',
        { ...input, answerAudience: audience },
      );
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      if (audience && JSON.stringify(audience) !== JSON.stringify(previousAudience)) {
        await sql.run(
          'INSERT INTO audit_logs (id, tenant_id, actor_user_id, action, target_type, target_id, result, occurred_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [
            runtime.newId(),
            c.req.param('tenantId') ?? null,
            session.actor.userId,
            'knowledge.audience.change',
            'knowledgeDocument',
            result.value.id,
            'success',
            runtime.nowIso(),
          ],
        );
      }
      return c.json(toSummary(result.value), 200);
    },
    'knowledge.publish': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const result = await knowledgeDocumentStatusChange(deps)(
        session.actor,
        c.req.param('tenantId') ?? '',
        c.req.param('knowledgeDocumentId') ?? '',
        'published',
      );
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      return c.json(toSummary(result.value), 200);
    },
    'knowledge.unpublish': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const result = await knowledgeDocumentStatusChange(deps)(
        session.actor,
        c.req.param('tenantId') ?? '',
        c.req.param('knowledgeDocumentId') ?? '',
        'draft',
      );
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      return c.json(toSummary(result.value), 200);
    },
  };
};
