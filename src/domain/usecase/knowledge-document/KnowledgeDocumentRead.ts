import type { KnowledgeDocument } from '../../entity/knowledge-document/KnowledgeDocument';
import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { KnowledgeDocumentRepository } from '../adapter-interface/repository/KnowledgeDocumentRepository';
import { failure, type Result, success } from '../Result';
import {
  isKnowledgeDocumentVisible,
  type OrganizationScopeDeps,
  viewableOrganizations,
} from './KnowledgeDocumentVisibility';

export const knowledgeDocumentRead =
  (deps: OrganizationScopeDeps & { readonly knowledgeDocumentRepository: KnowledgeDocumentRepository }) =>
  async (
    actor: AuthenticatedActor,
    tenantId: string,
    knowledgeDocumentId: string,
  ): Promise<Result<KnowledgeDocument>> => {
    const document = await deps.knowledgeDocumentRepository.findById(tenantId, knowledgeDocumentId);
    const scope = await viewableOrganizations(deps, actor);
    if (document === null || !isKnowledgeDocumentVisible(document, scope.visibleIds)) {
      return failure({ code: 'not_found' });
    }
    return success(document);
  };
