import type { IndustrySummary } from '../../../../src/contract/v1/dto';

export interface IndustryDraft {
  readonly name: string;
}
export const emptyIndustryDraft: IndustryDraft = { name: '' };
export const industryDraftFromSummary = (industry: IndustrySummary): IndustryDraft => ({ name: industry.name });
export const validateIndustryDraft = (draft: IndustryDraft): string | null =>
  draft.name.trim() === '' ? '業種名を入力してください。' : null;
