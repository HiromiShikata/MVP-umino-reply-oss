import { useState } from 'react';
import { Building2, Pencil, Plus, Trash2, Upload } from '@/shared/presentation/LucideIcons';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Input } from '../../../components/ui/Input';
import { PageHeader } from '../../../components/ui/PageHeader';
import { ScreenState } from '../../../shared/presentation/ScreenState';
import { movableParentOptions, type OrganizationNode } from '../../domain/OrganizationTree';

export type OrganizationListItem = OrganizationNode & { readonly userCount: number };

type Props = {
  readonly organizations: readonly OrganizationListItem[];
  readonly loading: boolean;
  readonly message: string | null;
  readonly status?: number;
  readonly reload?: () => Promise<void>;
  readonly onWrite: (method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown) => Promise<boolean>;
};
export const OrganizationManagement = ({ organizations, loading, message, status = 500, reload, onWrite }: Props) => {
  const [editing, setEditing] = useState<OrganizationListItem | null>(null);
  const [name, setName] = useState('');
  const [parent, setParent] = useState<string>('');
  const [adding, setAdding] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<OrganizationListItem | null>(null);
  const open = (organization: OrganizationListItem) => {
    setEditing(organization);
    setAdding(false);
    setName(organization.name);
    setParent(organization.parentOrganizationId ?? '');
  };
  const save = async () => {
    if (!name.trim()) return;
    const path = editing ? `/organizations/${editing.id}` : '/organizations';
    const ok = await onWrite(editing ? 'PUT' : 'POST', path, {
      name: name.trim(),
      parentOrganizationId: parent || null,
    });
    if (ok) {
      setEditing(null);
      setAdding(false);
    }
  };
  if (loading)
    return (
      <>
        <PageHeader title="組織" />
        <ScreenState kind="loading" />
      </>
    );
  const sorted = [...organizations].sort((left, right) => left.name.localeCompare(right.name, 'ja'));
  return (
    <div className="space-y-6">
      <PageHeader
        title="組織"
        actions={
          <div className="flex gap-3">
            <Button variant="outline" onClick={() => window.location.assign('/organizations/import')}>
              <Upload className="size-4" />
              アップロード
            </Button>
            <Button
              onClick={() => {
                setAdding(true);
                setEditing(null);
                setName('');
                setParent('');
              }}
            >
              {' '}
              <Plus className="size-5" />
              追加
            </Button>
          </div>
        }
      />
      {message ? (
        <ScreenState
          kind="failure"
          failure={{ status, message }}
          onReload={() => void reload?.()}
          onBack={() => window.history.back()}
        />
      ) : null}
      <section className="rounded-xl border border-line bg-surface p-6">
        {sorted.length === 0 ? (
          <ScreenState kind="empty" icon={Building2} title="組織はありません" />
        ) : (
          <ul className="divide-y divide-line">
            <li className="hidden gap-4 pb-2 text-sm text-muted md:flex">
              <span className="flex-1">組織</span>
              <span className="w-24 text-right">利用者</span>
              <span className="w-24" />
            </li>
            {sorted.map((organization) => (
              <li
                key={organization.id}
                className="flex flex-col gap-2 py-3 md:flex-row md:items-center md:gap-4 md:min-h-12"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Building2 className="size-5 shrink-0 text-primary" />
                  <span className="min-w-0 break-words font-medium">{organization.name}</span>
                </div>
                <span className="flex justify-between text-sm before:text-muted before:content-['利用者'] md:w-24 md:justify-end md:before:content-none">
                  {organization.userCount}
                </span>
                <div className="flex justify-end gap-3 md:w-24">
                  <button
                    type="button"
                    aria-label={`${organization.name}を編集`}
                    className="inline-flex size-10 items-center justify-center rounded-lg hover:bg-soft"
                    onClick={() => open(organization)}
                  >
                    <Pencil className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`${organization.name}を削除`}
                    className="inline-flex size-10 items-center justify-center rounded-lg hover:bg-soft"
                    onClick={() => setPendingDelete(organization)}
                  >
                    <Trash2 className="size-4 text-danger-fg" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {pendingDelete ? (
        <ConfirmDialog
          title="組織を削除しますか"
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            const target = pendingDelete;
            setPendingDelete(null);
            void onWrite('DELETE', `/organizations/${target.id}`);
          }}
        />
      ) : null}
      {editing || adding ? (
        <div className="rounded-xl border border-line bg-surface p-6">
          <h2 className="mb-4 text-lg font-bold">{editing ? '組織を編集' : '組織を追加'}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="組織名" maxLength={60} />
            <select
              className="min-h-12 rounded-lg border border-line px-3"
              value={parent}
              onChange={(event) => setParent(event.target.value)}
            >
              <option value="">上位の組織なし</option>
              {(editing ? movableParentOptions(organizations, editing.id) : organizations).map((organization) => (
                <option key={organization.id} value={organization.id}>
                  {organization.name}
                </option>
              ))}
            </select>
          </div>
          <div className="mt-4 flex justify-end gap-3">
            <Button
              variant="secondary"
              onClick={() => {
                setEditing(null);
                setAdding(false);
              }}
            >
              キャンセル
            </Button>
            <Button onClick={() => void save()}>保存</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
};
