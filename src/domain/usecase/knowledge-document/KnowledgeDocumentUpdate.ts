import type { KnowledgeDocument } from '../../entity/knowledge-document/KnowledgeDocument';
import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { KnowledgeDocumentRepository } from '../adapter-interface/repository/KnowledgeDocumentRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';
import type { KnowledgeDocumentWriteInput } from './KnowledgeDocumentCreate';
import {
  isKnowledgeDocumentVisible,
  type OrganizationScopeDeps,
  viewableOrganizations,
} from './KnowledgeDocumentVisibility';

export const knowledgeDocumentUpdate =
  (
    deps: OrganizationScopeDeps & {
      readonly knowledgeDocumentRepository: KnowledgeDocumentRepository;
      readonly runtime: RuntimePort;
      readonly callerCompanyRepository?: { findById(tenantId: string, id: string): Promise<unknown> };
      readonly industryRepository?: { findById(tenantId: string, id: string): Promise<unknown> };
      readonly auditLogRepository?: AuditLogRepository;
    },
  ) =>
  async (
    actor: AuthenticatedActor,
    tenantId: string,
    knowledgeDocumentId: string,
    input: KnowledgeDocumentWriteInput,
    actorUserId: string | null = null,
  ): Promise<Result<KnowledgeDocument>> => {
    const current = await deps.knowledgeDocumentRepository.findById(tenantId, knowledgeDocumentId);
    const scope = await viewableOrganizations(deps, actor);
    if (current === null || !isKnowledgeDocumentVisible(current, scope.visibleIds)) {
      return failure({ code: 'not_found' });
    }
    if (input.organizationId !== null && !scope.organizations.some(({ id }) => id === input.organizationId)) {
      return failure({ code: 'invalid_input', message: '組織を選び直してください。' });
    }
    if (
      input.organizationId !== null &&
      !isKnowledgeDocumentVisible({ organizationId: input.organizationId }, scope.visibleIds)
    ) {
      return failure({ code: 'forbidden' });
    }
    const audience = input.answerAudience ?? current.answerAudience ?? { kind: 'everyone' as const };
    if (audience.kind !== 'everyone') {
      const ids = audience.kind === 'caller_companies' ? audience.callerCompanyIds : audience.industryIds;
      const repository = audience.kind === 'caller_companies' ? deps.callerCompanyRepository : deps.industryRepository;
      if (
        ids.length === 0 ||
        !repository ||
        (await Promise.all(ids.map((id) => repository.findById(tenantId, id)))).some((value) => value === null)
      )
        return failure({ code: 'invalid_input', message: '相手を選び直してください。' });
    }
    const updated: KnowledgeDocument = {
      ...current,
      title: input.title,
      body: input.body,
      organizationId: input.organizationId,
      sourceUrl: input.sourceUrl,
      updatedAt: deps.runtime.nowIso(),
      answerAudience: audience,
    };
    await deps.knowledgeDocumentRepository.save(updated);
    if (
      deps.auditLogRepository &&
      JSON.stringify(audience) !== JSON.stringify(current.answerAudience ?? { kind: 'everyone' })
    )
      await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
        tenantId,
        actorUserId,
        action: 'knowledge.audience.change',
        targetType: 'knowledge_document',
        targetId: updated.id,
        result: 'success',
      });
    return success(updated);
  };
