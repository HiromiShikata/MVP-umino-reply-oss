import type { KnowledgeDocument } from '../../entity/knowledge-document/KnowledgeDocument';
import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { KnowledgeDocumentRepository } from '../adapter-interface/repository/KnowledgeDocumentRepository';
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
    },
  ) =>
  async (
    actor: AuthenticatedActor,
    tenantId: string,
    knowledgeDocumentId: string,
    input: KnowledgeDocumentWriteInput,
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
    const updated: KnowledgeDocument = {
      ...current,
      title: input.title,
      body: input.body,
      organizationId: input.organizationId,
      sourceUrl: input.sourceUrl,
      updatedAt: deps.runtime.nowIso(),
      answerAudience: input.answerAudience ?? current.answerAudience,
    };
    await deps.knowledgeDocumentRepository.save(updated);
    return success(updated);
  };
