import type { KnowledgeDocument, KnowledgeDocumentStatus } from '../../entity/knowledge-document/KnowledgeDocument';
import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { KnowledgeDocumentRepository } from '../adapter-interface/repository/KnowledgeDocumentRepository';
import { failure, type Result, success } from '../Result';
import {
  isKnowledgeDocumentVisible,
  type OrganizationScopeDeps,
  viewableOrganizations,
} from './KnowledgeDocumentVisibility';

export const knowledgeDocumentStatusChange =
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
    status: KnowledgeDocumentStatus,
  ): Promise<Result<KnowledgeDocument>> => {
    const current = await deps.knowledgeDocumentRepository.findById(tenantId, knowledgeDocumentId);
    const scope = await viewableOrganizations(deps, actor);
    if (current === null || !isKnowledgeDocumentVisible(current, scope.visibleIds)) {
      return failure({ code: 'not_found' });
    }
    const updated: KnowledgeDocument = { ...current, status, updatedAt: deps.runtime.nowIso() };
    await deps.knowledgeDocumentRepository.save(updated);
    return success(updated);
  };
