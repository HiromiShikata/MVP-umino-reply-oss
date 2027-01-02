import { useEffect, useState } from 'react';
import type { IndustrySummary } from '../../../../../src/contract/v1/dto';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Label } from '../../../components/ui/Label';
import type { IndustryDraft } from '../../domain/IndustryDraft';
import { emptyIndustryDraft, industryDraftFromSummary, validateIndustryDraft } from '../../domain/IndustryDraft';

export const IndustryForm = ({
  industry,
  onCancel,
  onSave,
}: {
  readonly industry: IndustrySummary | null;
  readonly onCancel: () => void;
  readonly onSave: (draft: IndustryDraft) => Promise<boolean>;
}) => {
  const [draft, setDraft] = useState<IndustryDraft>(industry ? industryDraftFromSummary(industry) : emptyIndustryDraft);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setDraft(industry ? industryDraftFromSummary(industry) : emptyIndustryDraft), [industry]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const validationMessage = validateIndustryDraft(draft);
    if (validationMessage) {
      setError(validationMessage);
      return;
    }
    if (await onSave(draft)) onCancel();
  };
  return (
    <div
      className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={industry ? '業種を変更' : '業種を追加'}
    >
      <form onSubmit={submit} className="w-full max-w-md space-y-5 rounded-xl bg-surface p-6 shadow-lg">
        <h2 className="text-lg font-bold">{industry ? '業種を変更' : '業種を追加'}</h2>
        <div className="space-y-2">
          <Label htmlFor="industry-name">業種名</Label>
          <Input id="industry-name" value={draft.name} onChange={(event) => setDraft({ name: event.target.value })} />
        </div>
        {error ? (
          <p role="alert" className="text-sm text-danger-fg">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onCancel}>
            キャンセル
          </Button>
          <Button type="submit">保存</Button>
        </div>
      </form>
    </div>
  );
};
