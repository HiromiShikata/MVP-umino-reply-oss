import { useEffect, useState } from 'react';
import type { CallerCompanySummary, IndustrySummary } from '../../../src/contract/v1/dto';
import { Alert, AlertDescription } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/Input';
import { PageHeader } from '../components/ui/PageHeader';
import { apiRequest } from '../shared/api/apiClient';
import { ScreenState, screenEmptyIcon } from '../shared/presentation/ScreenState';
import { useCurrentSession } from '../shell/adapter/repository/useCurrentSession';

type Company = CallerCompanySummary;
export const CallerCompaniesPage = ({
  initialTab = 'companies',
}: {
  readonly initialTab?: 'companies' | 'industries';
}) => {
  const EmptyIcon = screenEmptyIcon;
  const session = useCurrentSession();
  const [tab, setTab] = useState(initialTab);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [industries, setIndustries] = useState<IndustrySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Company | null | undefined>(undefined);
  const [editingIndustry, setEditingIndustry] = useState<IndustrySummary | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<{ kind: 'company' | 'industry'; id: string; name: string } | null>(null);
  const tenantId = session.kind === 'signedIn' ? (session.user.tenantId ?? '') : '';
  const reload = async () => {
    if (!tenantId) return;
    setLoading(true);
    const [companyResult, industryResult] = await Promise.all([
      apiRequest<{ callerCompanies: Company[] }>('GET', `/tenants/${tenantId}/caller-companies`),
      apiRequest<{ industries: IndustrySummary[] }>('GET', `/tenants/${tenantId}/industries`),
    ]);
    if (!companyResult.ok) setError(companyResult.message);
    else if (!industryResult.ok) setError(industryResult.message);
    else {
      setCompanies(companyResult.data.callerCompanies);
      setIndustries(industryResult.data.industries);
      setError('');
    }
    setLoading(false);
  };
  useEffect(() => {
    void reload();
  }, [tenantId]);
  if (session.kind === 'loading') return <ScreenState kind="loading" />;
  if (session.kind !== 'signedIn') return null;
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <PageHeader title="会社と業種" />
      <div className="flex gap-2 border-b border-line">
        <Button variant={tab === 'companies' ? 'default' : 'ghost'} onClick={() => setTab('companies')}>
          会社
        </Button>
        <Button variant={tab === 'industries' ? 'default' : 'ghost'} onClick={() => setTab('industries')}>
          業種
        </Button>
      </div>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {loading ? (
        <ScreenState kind="loading" />
      ) : tab === 'companies' ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>会社</CardTitle>
            <Button onClick={() => setEditing(null)}>会社を追加</Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {companies.length === 0 ? (
              <EmptyState icon={<EmptyIcon />} title="会社が登録されていません" />
            ) : (
              companies.map((company) => (
                <div
                  key={company.id}
                  className="flex flex-col gap-3 rounded-lg border border-line p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="font-semibold">{company.name}</div>
                    <div className="text-sm text-muted-foreground">{company.phoneNumbers.join('、')}</div>
                    <div className="text-sm text-muted-foreground">
                      {industries.find((i) => i.id === company.industryId)?.name ?? '業種未設定'}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setEditing(company)}>
                      編集
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={() => setDeleting({ kind: 'company', id: company.id, name: company.name })}
                    >
                      削除
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>業種</CardTitle>
            <Button onClick={() => setEditingIndustry(null)}>業種を追加</Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {industries.length === 0 ? (
              <EmptyState icon={<EmptyIcon />} title="業種が登録されていません" />
            ) : (
              industries.map((industry) => (
                <div key={industry.id} className="flex items-center justify-between rounded-lg border border-line p-4">
                  <span className="font-semibold">{industry.name}</span>
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setEditingIndustry(industry)}>
                      変更
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={() => setDeleting({ kind: 'industry', id: industry.id, name: industry.name })}
                    >
                      削除
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
      {editing !== undefined ? (
        <CompanyForm
          company={editing}
          industries={industries}
          tenantId={tenantId}
          onCancel={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined);
            void reload();
          }}
          onError={setError}
        />
      ) : null}
      {editingIndustry !== undefined ? (
        <IndustryForm
          industry={editingIndustry}
          tenantId={tenantId}
          onCancel={() => setEditingIndustry(undefined)}
          onSaved={() => {
            setEditingIndustry(undefined);
            void reload();
          }}
          onError={setError}
        />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          title={`${deleting.name}を削除しますか？`}
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            const path =
              deleting.kind === 'company'
                ? `/tenants/${tenantId}/caller-companies/${deleting.id}`
                : `/tenants/${tenantId}/industries/${deleting.id}`;
            void apiRequest('DELETE', path).then((result) => {
              if (!result.ok) setError(result.message);
              else void reload();
              setDeleting(null);
            });
          }}
        />
      ) : null}
    </div>
  );
};

const CompanyForm = ({
  company,
  industries,
  tenantId,
  onCancel,
  onSaved,
  onError,
}: {
  company: Company | null;
  industries: readonly IndustrySummary[];
  tenantId: string;
  onCancel: () => void;
  onSaved: () => void;
  onError: (message: string) => void;
}) => {
  const [name, setName] = useState(company?.name ?? '');
  const [industryId, setIndustryId] = useState(company?.industryId ?? '');
  const [phones, setPhones] = useState(company?.phoneNumbers ?? ['']);
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const result = await apiRequest(
      company ? 'PUT' : 'POST',
      company ? `/tenants/${tenantId}/caller-companies/${company.id}` : `/tenants/${tenantId}/caller-companies`,
      { name, industryId: industryId || null, phoneNumbers: phones.filter(Boolean) },
    );
    if (!result.ok) onError(result.message);
    else onSaved();
  };
  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 p-4">
      <form onSubmit={save} className="w-full max-w-lg space-y-4 rounded-xl bg-surface p-6 shadow-lg">
        <h2 className="text-lg font-bold">{company ? '会社を編集' : '会社を追加'}</h2>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="会社名" required />
        <select
          className="h-10 w-full rounded-md border border-input bg-background px-3"
          value={industryId}
          onChange={(e) => setIndustryId(e.target.value)}
        >
          <option value="">業種未設定</option>
          {industries.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </select>
        {phones.map((phone, index) => (
          <div className="flex gap-2" key={`${index}-${phone}`}>
            <Input
              value={phone}
              placeholder="電話番号"
              onChange={(e) => setPhones(phones.map((value, i) => (i === index ? e.target.value : value)))}
              required
            />
            <Button
              type="button"
              variant="outline"
              disabled={phones.length === 1}
              onClick={() => setPhones(phones.filter((_, i) => i !== index))}
            >
              削除
            </Button>
          </div>
        ))}
        <Button type="button" variant="outline" onClick={() => setPhones([...phones, ''])}>
          電話番号を追加
        </Button>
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

const IndustryForm = ({
  industry,
  tenantId,
  onCancel,
  onSaved,
  onError,
}: {
  industry: IndustrySummary | null;
  tenantId: string;
  onCancel: () => void;
  onSaved: () => void;
  onError: (message: string) => void;
}) => {
  const [name, setName] = useState(industry?.name ?? '');
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const result = await apiRequest(
      'PUT',
      industry ? `/tenants/${tenantId}/industries/${industry.id}` : `/tenants/${tenantId}/industries`,
      { name },
    );
    if (!result.ok) onError(result.message);
    else onSaved();
  };
  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 p-4">
      <form onSubmit={save} className="w-full max-w-md space-y-4 rounded-xl bg-surface p-6 shadow-lg">
        <h2 className="text-lg font-bold">{industry ? '業種を変更' : '業種を追加'}</h2>
        <Input value={name} onChange={(e) => setName(e.target.value)} required />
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
