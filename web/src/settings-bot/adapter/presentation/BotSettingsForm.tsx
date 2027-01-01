import { ChevronDown, ImagePlus, Send, Upload, X } from '@/shared/presentation/LucideIcons';
import type { BotSettingsDto } from '../../../../../src/contract/v1/dto';
import { Alert, AlertDescription } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Label } from '../../../components/ui/Label';
import type { SettingsSaveMessage } from '../../../settings-tabs/domain/SettingsSaveMessage';

const FIELD_LABEL_CLASS = 'flex flex-col gap-2 text-[15px] font-bold text-text';
const TEXT_AREA_CLASS =
  'min-h-24 w-full rounded-lg border border-line bg-surface p-3 text-base text-text focus-visible:outline-2 focus-visible:outline-primary';

export const BotSettingsForm = ({
  draft,
  onDraftChange,
  iconError,
  onIconSelected,
  saving,
  message,
  onSave,
}: {
  readonly draft: BotSettingsDto;
  readonly onDraftChange: (draft: BotSettingsDto) => void;
  readonly iconError: string | null;
  readonly onIconSelected: (file: File) => void;
  readonly saving: boolean;
  readonly message: SettingsSaveMessage;
  readonly onSave: () => void;
}) => (
  <form
    className="flex w-full max-w-[640px] flex-col gap-5"
    onSubmit={(event) => {
      event.preventDefault();
      onSave();
    }}
  >
    <section className="flex flex-col gap-5 rounded-xl border border-line bg-surface p-5">
      <Label className={FIELD_LABEL_CLASS}>
        ボットの名前
        <Input
          value={draft.botName}
          maxLength={40}
          required
          onChange={(event) => onDraftChange({ ...draft, botName: event.target.value })}
        />
      </Label>
      <Label className={FIELD_LABEL_CLASS}>
        会社名
        <Input
          value={draft.companyName}
          maxLength={100}
          required
          onChange={(event) => onDraftChange({ ...draft, companyName: event.target.value })}
        />
      </Label>
      <div className="flex flex-col gap-2 text-[15px] font-bold text-text">
        アイコン
        <div className="flex flex-wrap items-center gap-4 font-normal">
          {draft.iconDataUrl === null ? (
            <span className="flex size-14 items-center justify-center rounded-xl bg-soft text-on-soft">
              <ImagePlus aria-hidden="true" className="size-6" />
            </span>
          ) : (
            <img src={draft.iconDataUrl} alt="ボットのアイコン" className="size-14 rounded-xl border border-line" />
          )}
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-4 font-medium hover:bg-soft">
            <Upload aria-hidden="true" className="size-5" />
            <span>画像をアップロード</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file !== undefined) {
                  onIconSelected(file);
                }
                event.target.value = '';
              }}
            />
          </label>
          {draft.iconDataUrl === null ? null : (
            <Button type="button" variant="ghost" onClick={() => onDraftChange({ ...draft, iconDataUrl: null })}>
              <X aria-hidden="true" className="size-5" />
              <span>削除</span>
            </Button>
          )}
        </div>
        <p className="m-0 text-sm font-normal text-muted">PNG、JPEG、WebP、140 KB まで</p>
        {iconError === null ? null : <p className="m-0 font-normal text-danger-fg">{iconError}</p>}
      </div>
      <div className="flex flex-col gap-2 text-[15px] font-bold text-text">
        色
        <div className="flex h-12 max-w-64 items-center gap-3 rounded-lg border border-line bg-surface px-3 font-normal">
          <input
            type="color"
            aria-label="色を選ぶ"
            value={draft.accentColor}
            className="size-6 shrink-0 cursor-pointer rounded-md border-0 bg-transparent p-0"
            onChange={(event) => onDraftChange({ ...draft, accentColor: event.target.value.toUpperCase() })}
          />
          <input
            aria-label="色の値"
            value={draft.accentColor}
            maxLength={7}
            className="min-w-0 flex-1 bg-transparent font-mono text-base outline-none"
            onChange={(event) => onDraftChange({ ...draft, accentColor: event.target.value })}
          />
          <ChevronDown aria-hidden="true" className="size-5 text-muted" />
        </div>
      </div>
      <Label className={FIELD_LABEL_CLASS}>
        最初の案内
        <textarea
          className={TEXT_AREA_CLASS}
          value={draft.firstGreeting}
          maxLength={300}
          onChange={(event) => onDraftChange({ ...draft, firstGreeting: event.target.value })}
        />
      </Label>
    </section>
    <section
      aria-label="窓の見本"
      className="w-full max-w-[360px] self-center overflow-hidden rounded-2xl border border-line bg-page shadow-lg"
    >
      <header className="flex items-center gap-3 p-3 text-white" style={{ backgroundColor: draft.accentColor }}>
        {draft.iconDataUrl === null ? null : (
          <img src={draft.iconDataUrl} alt="" className="size-8 rounded-full bg-surface" />
        )}
        <span className="min-w-0 flex-1 break-all font-bold">{draft.companyName}</span>
        <X aria-hidden="true" className="size-5" />
      </header>
      <div className="flex min-h-36 flex-col gap-1.5 p-3">
        <span className="text-[15px] text-muted">{draft.botName}</span>
        <div className="w-fit max-w-[85%] rounded-xl border border-line bg-surface px-3 py-2 text-base">
          {draft.firstGreeting}
        </div>
      </div>
      <div className="flex items-center gap-2 border-t border-line bg-surface p-3">
        <span className="flex h-10 flex-1 items-center rounded-lg border border-line px-3 text-muted">質問を入力</span>
        <span
          className="flex size-12 shrink-0 items-center justify-center rounded-lg text-white"
          style={{ backgroundColor: draft.accentColor }}
        >
          <Send aria-hidden="true" className="size-5" />
        </span>
      </div>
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
