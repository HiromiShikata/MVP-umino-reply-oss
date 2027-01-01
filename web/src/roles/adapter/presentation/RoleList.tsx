import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Lock, Pencil, Plus, Shield, Trash2 } from '@/shared/presentation/LucideIcons';
import type { RoleSummary } from '../../../../../src/contract/v1/dto';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { PageHeader } from '../../../components/ui/PageHeader';
import { ScreenState } from '../../../shared/presentation/ScreenState';

const capability = (role: RoleSummary) => (role.kind === 'owner' ? 'すべて' : `${role.permissions.length}件`);

const FixedBadge = () => (
  <span className="ml-3 inline-flex items-center gap-1 rounded-md bg-soft px-2 py-1 text-sm text-on-soft">
    <Lock className="size-4" />
    固定
  </span>
);

export const RoleList = ({
  roles,
  loading,
  message,
  onDelete,
  status = 500,
  reload,
}: {
  readonly roles: readonly RoleSummary[];
  readonly loading: boolean;
  readonly message: string | null;
  readonly status?: number;
  readonly reload?: () => Promise<void>;
  readonly onDelete: (id: string) => Promise<boolean>;
}) => {
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState<string | null>(null);
  if (loading)
    return (
      <>
        <PageHeader title="ロール" />
        <ScreenState kind="loading" />
      </>
    );
  const actions = (role: RoleSummary) =>
    role.kind === 'custom' ? (
      <span className="inline-flex gap-3">
        <button type="button" aria-label={`${role.name}を編集`} onClick={() => navigate(`/roles/${role.id}`)}>
          <Pencil className="size-5 text-muted" />
        </button>
        <button type="button" aria-label={`${role.name}を削除`} onClick={() => setConfirm(role.id)}>
          <Trash2 className="size-5 text-danger-fg" />
        </button>
      </span>
    ) : null;
  return (
    <div className="space-y-6">
      <PageHeader
        title="ロール"
        actions={
          <Button onClick={() => navigate('/roles/new')}>
            <Plus className="size-5" />
            ロールを作成
          </Button>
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
      {roles.length > 0 ? (
        <>
          <ul className="space-y-3 md:hidden">
            {roles.map((role) => (
              <li key={role.id} className="space-y-3 rounded-xl border border-line bg-surface p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold">
                    {role.name}
                    {role.kind === 'owner' ? <FixedBadge /> : null}
                  </p>
                  {actions(role)}
                </div>
                <dl className="space-y-2">
                  <div className="flex justify-between">
                    <dt className="text-muted">できること</dt>
                    <dd>{capability(role)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted">利用者</dt>
                    <dd>{role.userCount}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
          <section className="hidden rounded-xl border border-line bg-surface md:block">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-line text-[15px] text-muted">
                  <th className="p-4">ロール</th>
                  <th className="p-4">できること</th>
                  <th className="p-4 text-right">利用者</th>
                  <th className="w-24 p-4">
                    <span className="sr-only">操作</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {roles.map((role) => (
                  <tr key={role.id} className="border-b border-line last:border-0">
                    <td className="p-4 font-bold">
                      {role.name}
                      {role.kind === 'owner' ? <FixedBadge /> : null}
                    </td>
                    <td className="p-4">{capability(role)}</td>
                    <td className="p-4 text-right">{role.userCount}</td>
                    <td className="p-4 text-right">{actions(role)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      ) : null}
      {roles.some((role) => role.kind === 'custom') ? null : (
        <ScreenState kind="empty" icon={Shield} title="作成したロールはありません" />
      )}
      {confirm ? (
        <ConfirmDialog
          title="ロールを削除しますか"
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            void onDelete(confirm);
            setConfirm(null);
          }}
        />
      ) : null}
    </div>
  );
};
