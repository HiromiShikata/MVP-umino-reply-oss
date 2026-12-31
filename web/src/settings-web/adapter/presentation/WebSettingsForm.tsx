import { useState } from 'react';
import { Copy, Plus, X } from '@/shared/presentation/LucideIcons';
import type { OrganizationSummary, WebSettingsDto } from '../../../../../src/contract/v1/dto';
import { Alert, AlertDescription } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Switch } from '../../../components/ui/Switch';
import type { SettingsSaveMessage } from '../../../settings-tabs/domain/SettingsSaveMessage';

export const widgetEmbedSnippet = (origin: string, siteCode: string): string =>
  `<script\n  src="${origin}/embed.js"\n  data-site-code="${siteCode}"\n  async></script>`;

export const WebSettingsForm = ({
  draft,
  onDraftChange,
  addError,
  onAddOrigin,
  saving,
  message,
  onSave,
  organizations,
}: {
  readonly draft: WebSettingsDto;
  readonly onDraftChange: (draft: WebSettingsDto) => void;
  readonly addError: string | null;
  readonly onAddOrigin: (origin: string) => void;
  readonly saving: boolean;
  readonly message: SettingsSaveMessage;
  readonly onSave: () => void;
  readonly organizations?: readonly Pick<OrganizationSummary, 'id' | 'name'>[];
}) => {
  const [adding, setAdding] = useState(false);
  const embedSnippet = widgetEmbedSnippet(window.location.origin, draft.siteCode);
  const [newOrigin, setNewOrigin] = useState('');
  const [copied, setCopied] = useState(false);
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
      <section className="flex items-center justify-between gap-4 rounded-xl border border-line bg-surface p-5">
        <h2 className="m-0 text-[15px] font-bold text-text">Web の受付</h2>
        <Switch
          aria-label="Web の受付"
          checked={draft.acceptingState === 'accepting'}
          onCheckedChange={(on) => onDraftChange({ ...draft, acceptingState: on ? 'accepting' : 'paused' })}
        />
      </section>
      <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
        <h2 className="m-0 text-[15px] font-bold text-text">許可するサイト</h2>
        <ul className="m-0 flex list-none flex-col p-0">
          {draft.allowedOrigins.map((origin) => (
            <li key={origin} className="flex min-h-12 items-center justify-between gap-3 border-b border-line">
              <span className="min-w-0 break-all">{origin}</span>
              <button
                type="button"
                aria-label={`${origin} を削除`}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-soft"
                onClick={() =>
                  onDraftChange({ ...draft, allowedOrigins: draft.allowedOrigins.filter((item) => item !== origin) })
                }
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </li>
          ))}
        </ul>
        {adding ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <Input
              type="url"
              inputMode="url"
              aria-label="サイトの URL"
              placeholder="https://"
              value={newOrigin}
              onChange={(event) => setNewOrigin(event.target.value)}
            />
            <Button
              variant="secondary"
              onClick={() => {
                onAddOrigin(newOrigin.trim());
                setNewOrigin('');
              }}
            >
              <span>追加</span>
            </Button>
          </div>
        ) : null}
        {addError === null ? null : <p className="m-0 text-danger-fg">{addError}</p>}
        <Button variant="outline" className="w-fit" onClick={() => setAdding(true)}>
          <Plus aria-hidden="true" className="size-5" />
          <span>サイトを追加</span>
        </Button>
      </section>
      <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
        <h2 className="m-0 text-[15px] font-bold text-text">サイトに貼るコード</h2>
        <pre className="m-0 whitespace-pre-wrap break-all rounded-lg border border-line bg-page p-3 font-mono text-[15px] leading-relaxed">
          {embedSnippet}
        </pre>
        <Button
          variant="outline"
          className="self-end"
          onClick={() => {
            void navigator.clipboard.writeText(embedSnippet).then(
              () => setCopied(true),
              () => setCopied(false),
            );
          }}
        >
          <Copy aria-hidden="true" className="size-5" />
          <span>{copied ? 'コピーしました' : 'コピー'}</span>
        </Button>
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
