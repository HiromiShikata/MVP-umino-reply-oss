import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Building2, Plus } from '@/shared/presentation/LucideIcons';
import type { TenantListItem } from '../../../../../src/contract/v1/dto';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { PageHeader } from '../../../components/ui/PageHeader';
import { ScreenState } from '../../../shared/presentation/ScreenState';
import { TenantStatusBadge } from './TenantStatusBadge';

export const AdminTenantList = ({
  tenants,
  message,
  loaded,
  onCreate,
  status = 500,
  reload,
}: {
  readonly tenants: readonly TenantListItem[];
  readonly message: string | null;
  readonly loaded: boolean;
  readonly onCreate: (name: string, email: string) => Promise<boolean>;
  readonly status?: number;
  readonly reload?: () => Promise<void>;
}) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  if (!loaded && message) {
    return (
      <div className="space-y-6">
        <PageHeader title="テナント" />
        <ScreenState
          kind="failure"
          failure={{ status, message }}
          onReload={() => void reload?.()}
          onBack={() => window.history.back()}
        />
      </div>
    );
  }
  if (!loaded) return <ScreenState kind="loading" />;
  return (
    <div className="space-y-6">
      <PageHeader
        title="テナント"
        actions={
          loaded ? (
            <Button onClick={() => setOpen(true)}>
              <Plus className="size-5" />
              テナントを追加
            </Button>
          ) : null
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
      {tenants.length === 0 ? (
        <Card className="p-6">
          <ScreenState kind="empty" icon={Building2} title="テナントはありません" />
        </Card>
      ) : (
        <>
          <ul className="space-y-3 md:hidden">
            {tenants.map((tenant) => (
              <li key={tenant.id}>
                <Card className="p-4">
                  <button
                    type="button"
                    className="text-left font-bold text-primary"
                    onClick={() => navigate(`/admin/tenants/${tenant.id}`)}
                  >
                    {tenant.name}
                  </button>
                  <dl className="mt-3 space-y-2">
                    <div className="flex justify-between">
                      <dt className="text-muted">稼働の状態</dt>
                      <dd>
                        <TenantStatusBadge status={tenant.status} />
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted">利用者</dt>
                      <dd>{tenant.usage.users}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted">問い合わせ</dt>
                      <dd>{tenant.usage.inquiries}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted">通話</dt>
                      <dd>{tenant.usage.calls}</dd>
                    </div>
                  </dl>
                </Card>
              </li>
            ))}
          </ul>
          <Card className="hidden overflow-x-auto md:block">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-line text-muted">
                  <th className="p-4">会社名</th>
                  <th className="p-4">稼働の状態</th>
                  <th className="p-4 text-right">利用者</th>
                  <th className="p-4 text-right">問い合わせ</th>
                  <th className="p-4 text-right">通話</th>
                </tr>
              </thead>
              <tbody>
                {tenants.map((tenant) => (
                  <tr key={tenant.id} className="border-b border-line">
                    <td className="p-4">
                      <button
                        type="button"
                        className="font-bold text-primary"
                        onClick={() => navigate(`/admin/tenants/${tenant.id}`)}
                      >
                        {tenant.name}
                      </button>
                    </td>
                    <td className="p-4">
                      <TenantStatusBadge status={tenant.status} />
                    </td>
                    <td className="p-4 text-right">{tenant.usage.users}</td>
                    <td className="p-4 text-right">{tenant.usage.inquiries}</td>
                    <td className="p-4 text-right">{tenant.usage.calls}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
      {open ? (
        <Card className="p-6">
          <h2 className="mb-4 text-lg font-bold">テナントを追加</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input placeholder="会社名" value={name} onChange={(e) => setName(e.target.value)} />
            <Input
              type="email"
              placeholder="所有者メールアドレス"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          {name.trim() === '' || email.trim() === '' ? (
            <p className="mt-4 text-sm text-muted">会社名と所有者メールアドレスを入力してください</p>
          ) : null}
          <div className="mt-4 flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              キャンセル
            </Button>
            <Button
              disabled={!name.trim() || !email.trim()}
              onClick={() =>
                void onCreate(name.trim(), email.trim()).then((ok) => {
                  if (ok) setOpen(false);
                })
              }
            >
              作成
            </Button>
          </div>
        </Card>
      ) : null}
    </div>
  );
};
