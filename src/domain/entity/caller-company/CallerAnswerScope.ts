import type { E164PhoneNumber } from './PhoneNumberE164';

export type AnswerAudience =
  | { readonly kind: 'everyone' }
  | { readonly kind: 'caller_companies'; readonly callerCompanyIds: readonly string[] }
  | {
      readonly kind: 'industries';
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

export const selectAnswerableDocuments = (input: CallerAnswerScopeInput): AnswerableDocument[] => {
  const matched = findMatchedCaller(input);
  return input.documents.filter((document) => {
    if (document.tenantId !== input.tenantId) return false;
    if (document.audience.kind === 'everyone') return true;
    if (document.audience.kind === 'caller_companies') {
      return matched !== null && document.audience.callerCompanyIds.includes(matched.callerCompanyId);
    }
    const matchesRegisteredIndustry =
      matched !== null && matched.industryId !== null && document.audience.industryIds.includes(matched.industryId);
    const matchesClaimedIndustry =
      document.audience.answersToClaimedIndustry &&
      input.claimedIndustryId !== null &&
      document.audience.industryIds.includes(input.claimedIndustryId);
    return matchesRegisteredIndustry || matchesClaimedIndustry;
  });
};
