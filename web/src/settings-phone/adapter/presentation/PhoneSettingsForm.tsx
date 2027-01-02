import { ChevronDown, Phone } from '@/shared/presentation/LucideIcons';
import type { OrganizationSummary, PhoneSettingsDto } from '../../../../../src/contract/v1/dto';
import { Alert, AlertDescription } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Label } from '../../../components/ui/Label';
import type { SettingsSaveMessage } from '../../../settings-tabs/domain/SettingsSaveMessage';

const FIELD_LABEL_CLASS = 'flex flex-col gap-2 text-[15px] font-bold text-text';
const TEXT_AREA_CLASS =
  'min-h-24 w-full rounded-lg border border-line bg-surface p-3 text-base text-text focus-visible:outline-2 focus-visible:outline-primary';
const SELECT_CLASS =
  'h-11 w-full min-w-0 appearance-none rounded-lg border border-line bg-surface px-3 font-normal text-base text-text focus-visible:outline-2 focus-visible:outline-primary';

export const receptionTimeOptions = (current: string): readonly string[] => {
  const steps = Array.from({ length: 48 }, (_, index) => {
    const hour = String(Math.floor(index / 2)).padStart(2, '0');
    return `${hour}:${index % 2 === 0 ? '00' : '30'}`;
  });
  return steps.includes(current) ? steps : [current, ...steps];
};

const TimeSelect = ({
  label,
  value,
  onChange,
}: {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
}) => (
  <div className="relative min-w-0 flex-1">
    <select
      aria-label={label}
      value={value}
      className={SELECT_CLASS}
      onChange={(event) => onChange(event.target.value)}
    >
      {receptionTimeOptions(value).map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
    <ChevronDown
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted"
    />
  </div>
);

export const PhoneSettingsForm = ({
  draft,
  onDraftChange,
  saving,
  message,
  onSave,
  organizations,
}: {
  readonly draft: PhoneSettingsDto;
  readonly onDraftChange: (draft: PhoneSettingsDto) => void;
  readonly saving: boolean;
  readonly message: SettingsSaveMessage;
  readonly onSave: () => void;
  readonly organizations?: readonly Pick<OrganizationSummary, 'id' | 'name'>[];
}) => {
  return (
    <form
      className="flex w-full max-w-[640px] flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <section className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-5">
        <label className="flex flex-col gap-2 text-[15px] font-bold text-text">
          担当の組織
          <select
            aria-label="担当の組織"
            className="h-11 rounded-lg border border-line bg-surface px-3 text-base font-normal"
            value={draft.organizationId ?? ''}
            onChange={(event) =>
              onDraftChange({ ...draft, organizationId: event.target.value === '' ? null : event.target.value })
            }
          >
            <option value="">指定なし（Owner だけが見られます）</option>
            {(organizations ?? []).map((organization) => (
              <option key={organization.id} value={organization.id}>
                {organization.name}
              </option>
            ))}
          </select>
        </label>
      </section>
      <section className="flex flex-col gap-5 rounded-xl border border-line bg-surface p-5">
        <div className="flex flex-col gap-2 text-[15px] font-bold text-text">
          電話番号
          {(draft.phoneNumbers.length > 0 ? draft.phoneNumbers : [null]).map((phoneNumber, index) => {
            const receiving = phoneNumber !== null;
            return (
              <div
                key={phoneNumber === null ? 'unset' : `${phoneNumber}-${index}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line px-4 py-3 font-normal"
              >
                <span className="flex items-center gap-2 text-base">
                  <Phone aria-hidden="true" className="size-5 text-muted" />
                  {phoneNumber ?? '未設定'}
                </span>
                <span
                  className={
                    receiving
                      ? 'inline-flex items-center rounded-full bg-soft px-3 py-1 text-sm font-medium text-on-soft'
                      : 'inline-flex items-center rounded-full border border-line px-3 py-1 text-sm font-medium text-muted'
                  }
                >
                  {receiving ? '受付中' : '受付停止'}
                </span>
              </div>
            );
          })}
          {draft.phoneNumbers.length === 0 ? (
            <p className="m-0 font-normal text-muted">電話番号はまだありません</p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2 text-[15px] font-bold text-text">
          受付時間
          <div className="flex items-center gap-3 font-normal">
            <TimeSelect
              label="受付開始"
              value={draft.receptionStartTime}
              onChange={(receptionStartTime) => onDraftChange({ ...draft, receptionStartTime })}
            />
            <span aria-hidden="true">〜</span>
            <TimeSelect
              label="受付終了"
              value={draft.receptionEndTime}
              onChange={(receptionEndTime) => onDraftChange({ ...draft, receptionEndTime })}
            />
          </div>
        </div>
        <Label className={FIELD_LABEL_CLASS}>
          引き継ぎ先の電話番号
          <Input
            type="tel"
            inputMode="tel"
            maxLength={30}
            value={draft.handoffDestination ?? ''}
            onChange={(event) =>
              onDraftChange({ ...draft, handoffDestination: event.target.value === '' ? null : event.target.value })
            }
          />
        </Label>
      </section>
      {draft.receptionFeatureState === 'released' ? (
        <section className="flex flex-col gap-5 rounded-xl border border-line bg-surface p-5">
          <label className={FIELD_LABEL_CLASS}>
            受付の方法
            <select
              aria-label="受付の方法"
              className={SELECT_CLASS}
              value={draft.receptionMode}
              onChange={(event) =>
                onDraftChange({ ...draft, receptionMode: event.target.value as PhoneSettingsDto['receptionMode'] })
              }
            >
              <option value="answer_registered">登録された会社の番号には答える</option>
              <option value="listen_only">答えずに用件を聞いて折り返す</option>
            </select>
          </label>
          <label className={FIELD_LABEL_CLASS}>
            録音の案内
            <select
              aria-label="録音の案内"
              className={SELECT_CLASS}
              value={draft.recordingMode}
              onChange={(event) =>
                onDraftChange({ ...draft, recordingMode: event.target.value as PhoneSettingsDto['recordingMode'] })
              }
            >
              <option value="ask_consent">通話の途中で録音の同意を尋ねる</option>
              <option value="announce_recording">冒頭で録音していると告げる</option>
            </select>
          </label>
        </section>
      ) : null}
      <section className="flex flex-col gap-5 rounded-xl border border-line bg-surface p-5">
        <Label className={FIELD_LABEL_CLASS}>
          最初の案内
          <textarea
            className={TEXT_AREA_CLASS}
            value={draft.greetingText}
            maxLength={500}
            onChange={(event) => onDraftChange({ ...draft, greetingText: event.target.value })}
          />
        </Label>
        <div className="flex flex-col gap-2 text-[15px] font-bold text-text">
          用件の聞き取り
          <p className="m-0 rounded-lg border border-line bg-surface p-3 text-base font-normal">
            ご用件をお聞かせください。
          </p>
        </div>
        <Label className={FIELD_LABEL_CLASS}>
          受付時間外の案内
          <textarea
            className={TEXT_AREA_CLASS}
            value={draft.outOfHoursGuidance}
            maxLength={500}
            onChange={(event) => onDraftChange({ ...draft, outOfHoursGuidance: event.target.value })}
          />
        </Label>
      </section>
      {message === null ? null : (
        <Alert variant={message.tone === 'error' ? 'destructive' : 'default'}>
          <AlertDescription>{message.text}</AlertDescription>
        </Alert>
      )}
      <div className="flex justify-end">
        <Button type="submit" disabled={saving}>
          保存
        </Button>
      </div>
    </form>
  );
};
