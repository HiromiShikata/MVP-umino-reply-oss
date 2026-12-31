import { ArrowLeftRight } from '@/shared/presentation/LucideIcons';
import type { TenantSettingsUpdateRequest } from '../../../../../src/contract/v1/dto';
import { Alert, AlertDescription } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { Label } from '../../../components/ui/Label';
import type { SettingsSaveMessage } from '../../../settings-tabs/domain/SettingsSaveMessage';

const FIELD_LABEL_CLASS = 'flex flex-col gap-2 text-[15px] font-bold text-text';
const SELECT_CLASS =
  'min-h-12 w-full min-w-40 rounded-lg border border-line bg-surface px-3 text-base font-normal text-text focus-visible:outline-2 focus-visible:outline-primary sm:w-40';
const CARD_CLASS = 'flex flex-col gap-5 p-6';

export const RECORDING_RETENTION_CHOICES = [30, 90, 180, 365] as const;
export const TRANSCRIPT_RETENTION_CHOICES = [90, 180, 365, 730] as const;

export const AiUsageMeter = ({ usageYen, limitYen }: { readonly usageYen: number; readonly limitYen: number }) => {
  const percent = limitYen <= 0 ? 100 : Math.min(100, Math.round((usageYen / limitYen) * 100));
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-2xl font-bold">¥{usageYen.toLocaleString('ja-JP')}</span>
        <span className="text-[15px] text-muted">/ 上限 ¥{limitYen.toLocaleString('ja-JP')}</span>
      </div>
      <div
        role="progressbar"
        aria-label="今月の AI 利用料の上限に対する割合"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-3 w-full overflow-hidden rounded-md border border-line bg-soft"
      >
        <div className="h-full bg-primary" style={{ width: `${percent}%` }} />
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <span className="w-full text-[15px] text-muted">上限に達したら</span>
        <ArrowLeftRight aria-hidden="true" className="size-5 text-primary" />
        <strong className="text-[15px] font-bold">担当者への引き継ぎのみ</strong>
      </div>
    </div>
  );
};

export const TenantSettingsForm = ({
  draft,
  onDraftChange,
  usageYen,
  limitYen,
  saving,
  message,
  onSave,
}: {
  readonly draft: TenantSettingsUpdateRequest;
  readonly onDraftChange: (draft: TenantSettingsUpdateRequest) => void;
  readonly usageYen: number;
  readonly limitYen: number;
  readonly saving: boolean;
  readonly message: SettingsSaveMessage;
  readonly onSave: () => void;
}) => (
  <form
    className="flex max-w-[1040px] flex-col gap-5"
    onSubmit={(event) => {
      event.preventDefault();
      onSave();
    }}
  >
    <Card className={CARD_CLASS}>
      <Label className={FIELD_LABEL_CLASS}>
        会社名
        <Input
          className="font-normal"
          value={draft.companyName}
          maxLength={100}
          required
          onChange={(event) => onDraftChange({ ...draft, companyName: event.target.value })}
        />
      </Label>
      <Label className={FIELD_LABEL_CLASS}>
        代表の連絡先メール
        <Input
          className="font-normal"
          type="email"
          inputMode="email"
          maxLength={254}
          value={draft.contactEmail ?? ''}
          onChange={(event) =>
            onDraftChange({ ...draft, contactEmail: event.target.value.trim() === '' ? null : event.target.value })
          }
        />
      </Label>
    </Card>
    <Card className={CARD_CLASS}>
      <h2 className="m-0 text-lg font-bold">保存期間</h2>
      <Label className="flex flex-wrap items-center justify-between gap-4 text-[15px] font-medium text-text">
        録音
        <select
          className={SELECT_CLASS}
          value={draft.recordingRetentionDays}
          onChange={(event) => onDraftChange({ ...draft, recordingRetentionDays: Number(event.target.value) })}
        >
          {RECORDING_RETENTION_CHOICES.map((days) => (
            <option key={days} value={days}>
              {days}日
            </option>
          ))}
        </select>
      </Label>
      <Label className="flex flex-wrap items-center justify-between gap-4 text-[15px] font-medium text-text">
        文字起こしと問い合わせ
        <select
          className={SELECT_CLASS}
          value={draft.transcriptRetentionDays}
          onChange={(event) => onDraftChange({ ...draft, transcriptRetentionDays: Number(event.target.value) })}
        >
          {TRANSCRIPT_RETENTION_CHOICES.map((days) => (
            <option key={days} value={days}>
              {days}日
            </option>
          ))}
        </select>
      </Label>
    </Card>
    <Card className={CARD_CLASS}>
      <h2 className="m-0 text-lg font-bold">今月の AI 利用料</h2>
      <AiUsageMeter usageYen={usageYen} limitYen={limitYen} />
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
