import type { E164PhoneNumber } from './PhoneNumberE164';

export type AnswerAudience =
  | { readonly kind: 'everyone' }
  | {
      readonly kind: 'limited';
      readonly callerCompanyIds: readonly string[];
      readonly industryIds: readonly string[];
      readonly answersToClaimedIndustry: boolean;
    };

export interface AnswerableDocument {
  readonly id: string;
  readonly tenantId: string;
  readonly title: string;
  readonly body: string;
  readonly audience: AnswerAudience;
}

export interface RegisteredCallerPhoneNumber {
  readonly tenantId: string;
  readonly callerCompanyId: string;
  readonly industryId: string | null;
  readonly phoneNumber: E164PhoneNumber;
}

export interface CallerAnswerScopeInput {
  readonly tenantId: string;
  readonly callerPhoneNumber: E164PhoneNumber | null;
  readonly claimedIndustryId: string | null;
  readonly registeredCallerPhoneNumbers: readonly RegisteredCallerPhoneNumber[];
  readonly documents: readonly AnswerableDocument[];
}

const findMatchedCaller = (input: CallerAnswerScopeInput): RegisteredCallerPhoneNumber | null => {
  if (input.callerPhoneNumber === null) return null;
  return (
    input.registeredCallerPhoneNumbers.find(
      (registered) => registered.tenantId === input.tenantId && registered.phoneNumber === input.callerPhoneNumber,
    ) ?? null
  );
};

const isLimitedDocumentAnswerable = (
  audience: Extract<AnswerAudience, { kind: 'limited' }>,
  matched: RegisteredCallerPhoneNumber,
  claimedIndustryId: string | null,
): boolean => {
  if (audience.callerCompanyIds.includes(matched.callerCompanyId)) return true;
  if (matched.industryId !== null && audience.industryIds.includes(matched.industryId)) return true;
  return (
    audience.answersToClaimedIndustry && claimedIndustryId !== null && audience.industryIds.includes(claimedIndustryId)
  );
};

export const selectAnswerableDocuments = (input: CallerAnswerScopeInput): AnswerableDocument[] => {
  const matched = findMatchedCaller(input);
  return input.documents.filter((document) => {
    if (document.tenantId !== input.tenantId) return false;
    if (document.audience.kind === 'everyone') return true;
    if (matched === null) return false;
    return isLimitedDocumentAnswerable(document.audience, matched, input.claimedIndustryId);
  });
};
