import type { CallerCompanySummary, CallerCompanyWriteRequest, IndustrySummary } from '../../../../src/contract/v1/dto';

export interface CallerCompanyDraft {
  readonly name: string;
  readonly industryId: string | null;
  readonly phoneNumbers: readonly string[];
}

export const emptyCallerCompanyDraft: CallerCompanyDraft = {
  name: '',
  industryId: null,
  phoneNumbers: [''],
};

export const callerCompanyDraftFromSummary = (company: CallerCompanySummary): CallerCompanyDraft => ({
  name: company.name,
  industryId: company.industryId,
  phoneNumbers: company.phoneNumbers,
});

export const callerCompanyRequestFromDraft = (draft: CallerCompanyDraft): CallerCompanyWriteRequest => ({
  name: draft.name.trim(),
  industryId: draft.industryId,
  phoneNumbers: draft.phoneNumbers.map((phoneNumber) => phoneNumber.trim()),
});

export const validateCallerCompanyDraft = (draft: CallerCompanyDraft): string | null => {
  if (draft.name.trim() === '') return '会社名を入力してください。';
  if (draft.phoneNumbers.length === 0 || draft.phoneNumbers.some((phoneNumber) => phoneNumber.trim() === ''))
    return '電話番号を入力してください。';
  return null;
};

export const industryNameForCallerCompany = (
  company: CallerCompanySummary,
  industries: readonly IndustrySummary[],
): string => industries.find((industry) => industry.id === company.industryId)?.name ?? 'なし';
