import { useEffect, useState } from 'react';
import type { CallerCompanySummary, IndustrySummary } from '../../../../../src/contract/v1/dto';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Label } from '../../../components/ui/Label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../components/ui/Select';
import type { CallerCompanyDraft } from '../../domain/CallerCompanyDraft';
import {
  callerCompanyDraftFromSummary,
  emptyCallerCompanyDraft,
  validateCallerCompanyDraft,
} from '../../domain/CallerCompanyDraft';

export const CallerCompanyForm = ({
  company,
  industries,
  onCancel,
  onSave,
}: {
  readonly company: CallerCompanySummary | null;
  readonly industries: readonly IndustrySummary[];
  readonly onCancel: () => void;
  readonly onSave: (draft: CallerCompanyDraft) => Promise<boolean>;
}) => {
  const [draft, setDraft] = useState<CallerCompanyDraft>(
    company ? callerCompanyDraftFromSummary(company) : emptyCallerCompanyDraft,
  );
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setDraft(company ? callerCompanyDraftFromSummary(company) : emptyCallerCompanyDraft), [company]);
  const updatePhone = (index: number, value: string) =>
    setDraft((current) => ({
      ...current,
      phoneNumbers: current.phoneNumbers.map((phone, phoneIndex) => (phoneIndex === index ? value : phone)),
    }));
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const validationMessage = validateCallerCompanyDraft(draft);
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
      aria-label={company ? '会社を編集' : '会社を追加'}
    >
      <form
        onSubmit={submit}
        className="max-h-[90vh] w-full max-w-lg space-y-5 overflow-y-auto rounded-xl bg-surface p-6 shadow-lg"
      >
        <h2 className="text-lg font-bold">{company ? '会社を編集' : '会社を追加'}</h2>
        <div className="space-y-2">
          <Label htmlFor="caller-company-name">会社名</Label>
          <Input
            id="caller-company-name"
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          />
        </div>
        <div className="space-y-2">
          <Label>業種</Label>
          <Select
            value={draft.industryId ?? 'none'}
            onValueChange={(value) => setDraft({ ...draft, industryId: value === 'none' ? null : value })}
          >
            <SelectTrigger>
              <SelectValue placeholder="業種を選択" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">なし</SelectItem>
              {industries.map((industry) => (
                <SelectItem key={industry.id} value={industry.id}>
                  {industry.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">電話番号</legend>
          {draft.phoneNumbers.map((phoneNumber, index) => (
            <div className="flex gap-2" key={`phone-${index}`}>
              <Input
                aria-label={`電話番号${index + 1}`}
                value={phoneNumber}
                onChange={(event) => updatePhone(index, event.target.value)}
              />
              <Button
                type="button"
                variant="outline"
                disabled={draft.phoneNumbers.length === 1}
                onClick={() =>
                  setDraft({
                    ...draft,
                    phoneNumbers: draft.phoneNumbers.filter((_, phoneIndex) => phoneIndex !== index),
                  })
                }
              >
                削除
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            onClick={() => setDraft({ ...draft, phoneNumbers: [...draft.phoneNumbers, ''] })}
          >
            電話番号を追加
          </Button>
        </fieldset>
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
