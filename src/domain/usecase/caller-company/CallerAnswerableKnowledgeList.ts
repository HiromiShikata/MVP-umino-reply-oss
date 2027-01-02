import { type AnswerableDocument, selectAnswerableDocuments } from '../../entity/caller-company/CallerAnswerScope';
import { toE164PhoneNumber } from '../../entity/caller-company/PhoneNumberE164';

type StoredDocument = Omit<AnswerableDocument, 'audience'> & {
  readonly audience?: AnswerableDocument['audience'];
  readonly status?: 'draft' | 'published';
};

export const callerAnswerableKnowledgeList =
  (deps: {
    readonly knowledgeDocumentRepository: { listPublished(tenantId: string): Promise<readonly StoredDocument[]> };
    readonly callerAnswerScope?: (input: {
      tenantId: string;
      callerPhoneNumber: string | null;
      claimedIndustryId: string | null;
      documents: readonly StoredDocument[];
    }) => readonly StoredDocument[];
  }) =>
  async (input: { tenantId: string; callerPhoneNumber: string | null; claimedIndustryId: string | null }) => {
    const documents = await deps.knowledgeDocumentRepository.listPublished(input.tenantId);
    const callerPhoneNumber = input.callerPhoneNumber === null ? null : toE164PhoneNumber(input.callerPhoneNumber);
    const published = documents.filter((document) => document.status === undefined || document.status === 'published');
    const selected = deps.callerAnswerScope
      ? deps.callerAnswerScope({ ...input, callerPhoneNumber, documents: published })
      : selectAnswerableDocuments({
          tenantId: input.tenantId,
          callerPhoneNumber,
          claimedIndustryId: input.claimedIndustryId,
          registeredCallerPhoneNumbers: [],
          documents: published.filter((document): document is AnswerableDocument => document.audience !== undefined),
        });
    return selected.map(({ id, title, body }) => ({ id, title, body }));
  };
