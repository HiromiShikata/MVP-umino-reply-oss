import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { PageHeader } from '../components/ui/PageHeader';
import { apiRequest } from '../shared/api/apiClient';
import { useCurrentSession } from '../shell/adapter/repository/useCurrentSession';

type Company = { id: string; name: string; phoneNumbers: string[]; industryId: string | null };
export const CallerCompaniesPage = () => {
  const session = useCurrentSession();
  const [companies, setCompanies] = useState<Company[]>([]);
  useEffect(() => {
    if (session.kind !== 'signedIn') return;
    void apiRequest<{ callerCompanies: Company[] }>('GET', `/tenants/${session.user.tenantId}/caller-companies`).then(
      (result) => {
        if (result.ok) setCompanies(result.data.callerCompanies);
      },
    );
  }, [session]);
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <PageHeader title="会社と業種" description="電話番号から答える相手を設定します。" />
      <Card>
        <CardHeader>
          <CardTitle>会社</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {companies.map((company) => (
            <div key={company.id} className="rounded-lg border p-4">
              <div className="font-semibold">{company.name}</div>
              <div className="text-sm text-muted-foreground">{company.phoneNumbers.join('、')}</div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
};
