import { type AnswerableDocument, selectAnswerableDocuments } from '../../entity/caller-company/CallerAnswerScope';
import { toE164PhoneNumber } from '../../entity/caller-company/PhoneNumberE164';
import type { CallerCompanyRepository } from '../adapter-interface/repository/CallerCompanyRepository';

type StoredDocument = Omit<AnswerableDocument, 'audience'> & {
  readonly audience?: AnswerableDocument['audience'];
  readonly status?: 'draft' | 'published';
};

export const callerAnswerableKnowledgeList =
  <
    T extends {
      readonly knowledgeDocumentRepository: { listPublished(tenantId: string): Promise<readonly StoredDocument[]> };
      readonly callerCompanyRepository?: Pick<CallerCompanyRepository, 'listByTenant'>;
    },
  >(
    deps: T,
  ) =>
  async (input: { tenantId: string; callerPhoneNumber: string | null; claimedIndustryId: string | null }) => {
    const documents = await deps.knowledgeDocumentRepository.listPublished(input.tenantId);
    const callerPhoneNumber = input.callerPhoneNumber === null ? null : toE164PhoneNumber(input.callerPhoneNumber);
    const published = documents.filter((document) => document.status === undefined || document.status === 'published');
    const registeredCallerPhoneNumbers = deps.callerCompanyRepository
      ? (await deps.callerCompanyRepository.listByTenant(input.tenantId)).flatMap((company) =>
          company.phoneNumbers.flatMap((phoneNumber) => {
            const normalizedPhoneNumber = toE164PhoneNumber(phoneNumber);
            return normalizedPhoneNumber === null
              ? []
              : [
                  {
                    tenantId: company.tenantId,
                    callerCompanyId: company.id,
                    industryId: company.industryId,
                    phoneNumber: normalizedPhoneNumber,
                  },
                ];
          }),
        )
      : [];
    const selected = selectAnswerableDocuments({
      tenantId: input.tenantId,
      callerPhoneNumber,
      claimedIndustryId: input.claimedIndustryId,
      registeredCallerPhoneNumbers,
      documents: published.map((document) => ({
        ...document,
        audience: document.audience ?? { kind: 'everyone' as const },
      })),
    });
    return selected.map(({ id, title, body }) => ({ id, title, body }));
  };
