import type { KnowledgeDocument } from '../../entity/knowledge-document/KnowledgeDocument';
import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { KnowledgeDocumentRepository } from '../adapter-interface/repository/KnowledgeDocumentRepository';
import {
  isKnowledgeDocumentVisible,
  type OrganizationScopeDeps,
  viewableOrganizations,
} from './KnowledgeDocumentVisibility';

export const knowledgeDocumentList =
  (deps: OrganizationScopeDeps & { readonly knowledgeDocumentRepository: KnowledgeDocumentRepository }) =>
  async (actor: AuthenticatedActor, tenantId: string): Promise<KnowledgeDocument[]> => {
    const { visibleIds } = await viewableOrganizations(deps, actor);
    const documents = await deps.knowledgeDocumentRepository.listByTenant(tenantId);
    return documents.filter((document) => isKnowledgeDocumentVisible(document, visibleIds));
  };
