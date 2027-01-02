import { Globe } from '@/shared/presentation/LucideIcons';
import type { CallerCompanySummary, IndustrySummary, OrganizationSummary } from '../../../../../src/contract/v1/dto';
import type { AnswerAudience } from '../../../../../src/domain/entity/caller-company/CallerAnswerScope';
import { Alert, AlertDescription } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { Label } from '../../../components/ui/Label';
import { Switch } from '../../../components/ui/Switch';
import type { KnowledgeDocumentDraft } from '../../domain/KnowledgeDocumentDraft';

const callerAudience = (audience: AnswerAudience): Extract<AnswerAudience, { kind: 'caller_companies' }> =>
  audience.kind === 'caller_companies' ? audience : { kind: 'caller_companies', callerCompanyIds: [] };
const industryAudience = (audience: AnswerAudience): Extract<AnswerAudience, { kind: 'industries' }> =>
  audience.kind === 'industries' ? audience : { kind: 'industries', industryIds: [], answersToClaimedIndustry: false };

const FIELD_LABEL_CLASS = 'flex flex-col gap-2 text-[15px] font-bold text-text';

const TEXT_AREA_CLASS =
  'min-h-48 w-full rounded-lg border border-line bg-surface p-3 text-base font-normal text-text focus-visible:outline-2 focus-visible:outline-primary';

export const KnowledgeDocumentForm = ({
  draft,
  onDraftChange,
  organizations,
  isNew,
  published,
  saving,
  message,
  onSave,
  onPublishedChange,
  companies = [],
  industries = [],
  phoneReceptionReleased = false,
}: {
  readonly draft: KnowledgeDocumentDraft;
  readonly onDraftChange: (draft: KnowledgeDocumentDraft) => void;
  readonly organizations: readonly OrganizationSummary[];
  readonly isNew: boolean;
  readonly published: boolean;
  readonly saving: boolean;
  readonly message: { readonly tone: 'error' | 'success'; readonly text: string } | null;
  readonly onSave: () => void;
  readonly onPublishedChange: (published: boolean) => void;
  readonly companies?: readonly CallerCompanySummary[];
  readonly industries?: readonly IndustrySummary[];
  readonly phoneReceptionReleased?: boolean;
}) => (
  <form
    className="flex max-w-[1040px] flex-col gap-5"
    onSubmit={(event) => {
      event.preventDefault();
      onSave();
    }}
  >
    <Card className="p-6">
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="min-h-11 text-[15px] font-bold text-text">公開</span>
          <Switch
            aria-label="公開"
            checked={published}
            disabled={isNew || saving}
            onCheckedChange={onPublishedChange}
          />
        </div>
        <Label className={FIELD_LABEL_CLASS}>
          題名
          <Input
            value={draft.title}
            className="font-normal"
            maxLength={200}
            required
            onChange={(event) => onDraftChange({ ...draft, title: event.target.value })}
          />
        </Label>
        {phoneReceptionReleased ? (
          <fieldset className="flex flex-col gap-3">
            <legend className={FIELD_LABEL_CLASS}>答える相手</legend>
            <label className="flex items-center gap-2 text-sm font-normal">
              <input
                type="radio"
                name="answerAudience"
                checked={draft.answerAudience.kind === 'everyone'}
                onChange={() => onDraftChange({ ...draft, answerAudience: { kind: 'everyone' } })}
              />
              全員
            </label>
            <label className="flex items-center gap-2 text-sm font-normal">
              <input
                type="radio"
                name="answerAudience"
                checked={draft.answerAudience.kind === 'caller_companies'}
                onChange={() =>
                  onDraftChange({ ...draft, answerAudience: { kind: 'caller_companies', callerCompanyIds: [] } })
                }
              />
              会社を選ぶ
            </label>
            {draft.answerAudience.kind === 'caller_companies'
              ? companies.map((company) => (
                  <label key={company.id} className="ml-6 flex items-center gap-2 text-sm font-normal">
                    <input
                      type="checkbox"
                      checked={callerAudience(draft.answerAudience).callerCompanyIds.includes(company.id)}
                      onChange={(event) =>
                        onDraftChange({
                          ...draft,
                          answerAudience: {
                            kind: 'caller_companies',
                            callerCompanyIds: event.target.checked
                              ? [...callerAudience(draft.answerAudience).callerCompanyIds, company.id]
                              : callerAudience(draft.answerAudience).callerCompanyIds.filter((id) => id !== company.id),
                          },
                        })
                      }
                    />
                    {company.name}
                  </label>
                ))
              : null}
            <label className="flex items-center gap-2 text-sm font-normal">
              <input
                type="radio"
                name="answerAudience"
                checked={draft.answerAudience.kind === 'industries'}
                onChange={() =>
                  onDraftChange({
                    ...draft,
                    answerAudience: { kind: 'industries', industryIds: [], answersToClaimedIndustry: false },
                  })
                }
              />
              業種を選ぶ
            </label>
            {draft.answerAudience.kind === 'industries' ? (
              <>
                {industries.map((industry) => (
                  <label key={industry.id} className="ml-6 flex items-center gap-2 text-sm font-normal">
                    <input
                      type="checkbox"
                      checked={industryAudience(draft.answerAudience).industryIds.includes(industry.id)}
                      onChange={(event) =>
                        onDraftChange({
                          ...draft,
                          answerAudience: {
                            kind: 'industries',
                            industryIds: event.target.checked
                              ? [...industryAudience(draft.answerAudience).industryIds, industry.id]
                              : industryAudience(draft.answerAudience).industryIds.filter((id) => id !== industry.id),
                            answersToClaimedIndustry: industryAudience(draft.answerAudience).answersToClaimedIndustry,
                          },
                        })
                      }
                    />
                    {industry.name}
                  </label>
                ))}
                <label className="ml-6 flex items-center gap-2 text-sm font-normal">
                  <input
                    type="checkbox"
                    checked={industryAudience(draft.answerAudience).answersToClaimedIndustry}
                    onChange={(event) =>
                      onDraftChange({
                        ...draft,
                        answerAudience: {
                          kind: 'industries',
                          industryIds: industryAudience(draft.answerAudience).industryIds,
                          answersToClaimedIndustry: event.target.checked,
                        },
                      })
                    }
                  />
                  名乗った業種でも答える
                </label>
              </>
            ) : null}
          </fieldset>
        ) : null}
        <Label className={FIELD_LABEL_CLASS}>
          本文
          <textarea
            className={TEXT_AREA_CLASS}
            value={draft.body}
            maxLength={20000}
            required
            onChange={(event) => onDraftChange({ ...draft, body: event.target.value })}
          />
        </Label>
        <Label className={FIELD_LABEL_CLASS}>
          出典の URL
          <div className="relative">
            <Globe
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted"
            />
            <Input
              type="url"
              inputMode="url"
              value={draft.sourceUrl}
              placeholder="https://"
              className="pl-10 font-normal"
              onChange={(event) => onDraftChange({ ...draft, sourceUrl: event.target.value })}
            />
          </div>
        </Label>
        <Label className={FIELD_LABEL_CLASS}>
          組織
          <select
            className="min-h-12 w-full rounded-lg border border-line bg-surface px-3 text-base font-normal text-text focus-visible:outline-2 focus-visible:outline-primary"
            value={draft.organizationId ?? ''}
            onChange={(event) =>
              onDraftChange({ ...draft, organizationId: event.target.value === '' ? null : event.target.value })
            }
          >
            <option value="">全体</option>
            {organizations.map((organization) => (
              <option key={organization.id} value={organization.id}>
                {organization.name}
              </option>
            ))}
          </select>
        </Label>
      </div>
    </Card>
    {message === null ? null : (
      <Alert variant={message.tone === 'error' ? 'destructive' : 'default'}>
        <AlertDescription>{message.text}</AlertDescription>
      </Alert>
    )}
    <div className="flex justify-end">
      <Button type="submit" disabled={saving} className="min-w-[160px] max-sm:w-full">
        保存
      </Button>
    </div>
  </form>
);
