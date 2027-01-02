import type { AnswerAudience } from '../../entity/caller-company/CallerAnswerScope';
import type { KnowledgeDocument } from '../../entity/knowledge-document/KnowledgeDocument';
import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { KnowledgeDocumentRepository } from '../adapter-interface/repository/KnowledgeDocumentRepository';
import { failure, type Result, success } from '../Result';
import {
  isKnowledgeDocumentVisible,
  type OrganizationScopeDeps,
  viewableOrganizations,
} from './KnowledgeDocumentVisibility';

export interface KnowledgeDocumentWriteInput {
  readonly title: string;
  readonly body: string;
  readonly organizationId: string | null;
  readonly sourceUrl: string | null;
  readonly answerAudience?: AnswerAudience;
}

export const knowledgeDocumentCreate =
  (
    deps: OrganizationScopeDeps & {
      readonly knowledgeDocumentRepository: KnowledgeDocumentRepository;
      readonly runtime: RuntimePort;
    },
  ) =>
  async (
    actor: AuthenticatedActor,
    tenantId: string,
    input: KnowledgeDocumentWriteInput,
  ): Promise<Result<KnowledgeDocument>> => {
    const scope = await viewableOrganizations(deps, actor);
    if (input.organizationId !== null && !scope.organizations.some(({ id }) => id === input.organizationId)) {
      return failure({ code: 'invalid_input', message: '組織を選び直してください。' });
    }
    if (
      input.organizationId !== null &&
      !isKnowledgeDocumentVisible({ organizationId: input.organizationId }, scope.visibleIds)
    ) {
      return failure({ code: 'forbidden' });
    }
    const document: KnowledgeDocument = {
      id: deps.runtime.newId(),
      tenantId,
      organizationId: input.organizationId,
      title: input.title,
      body: input.body,
      sourceUrl: input.sourceUrl,
      status: 'draft',
      updatedAt: deps.runtime.nowIso(),
      answerAudience: input.answerAudience ?? { kind: 'everyone' },
    };
    await deps.knowledgeDocumentRepository.save(document);
    return success(document);
  };
