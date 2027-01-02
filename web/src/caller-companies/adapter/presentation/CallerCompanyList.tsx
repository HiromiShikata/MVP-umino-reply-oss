import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { CallerCompanySummary, IndustrySummary } from '../../../../../src/contract/v1/dto';
import { Button } from '../../../components/ui/Button';
import { Card, CardContent } from '../../../components/ui/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { PageHeader } from '../../../components/ui/PageHeader';
import { ScreenState, screenEmptyIcon } from '../../../shared/presentation/ScreenState';
import { industryNameForCallerCompany } from '../../domain/CallerCompanyDraft';
import { CallerCompanyForm } from './CallerCompanyForm';

export const CallerCompanyList = ({
  callerCompanies,
  industries,
  loading,
  message,
  status = 500,
  reload,
  onSave,
  onDelete,
}: {
  readonly callerCompanies: readonly CallerCompanySummary[];
  readonly industries: readonly IndustrySummary[];
  readonly loading: boolean;
  readonly message: string | null;
  readonly status?: number;
  readonly reload?: () => Promise<void>;
  readonly onSave: (
    id: string | null,
    draft: import('../../domain/CallerCompanyDraft').CallerCompanyDraft,
  ) => Promise<boolean>;
  readonly onDelete: (id: string) => Promise<boolean>;
}) => {
  const navigate = useNavigate();
  const EmptyIcon = screenEmptyIcon;
  const [editing, setEditing] = useState<CallerCompanySummary | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<CallerCompanySummary | null>(null);
  if (loading)
    return (
      <>
        <PageHeader title="会社" />
        <ScreenState kind="loading" />
      </>
    );
  return (
    <div className="space-y-6">
      <PageHeader title="会社" actions={<Button onClick={() => setEditing(null)}>会社を追加</Button>} />
      <nav className="flex gap-2 border-b border-line" aria-label="会社と業種">
        <Button variant="default" onClick={() => navigate('/caller-companies')}>
          会社
        </Button>
        <Button variant="ghost" onClick={() => navigate('/industries')}>
          業種
        </Button>
      </nav>
      {message ? (
        <ScreenState
          kind="failure"
          failure={{ status, message }}
          onReload={() => void reload?.()}
          onBack={() => window.history.back()}
        />
      ) : null}
      {callerCompanies.length === 0 ? (
        <EmptyState icon={<EmptyIcon />} title="会社が登録されていません" />
      ) : (
        <Card>
          <CardContent className="p-0">
            <ul>
              {callerCompanies.map((company) => (
                <li
                  key={company.id}
                  className="flex flex-col gap-4 border-b border-line p-5 last:border-0 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="space-y-2">
                    <h2 className="font-bold">{company.name}</h2>
                    <p className="text-sm text-muted">業種: {industryNameForCallerCompany(company, industries)}</p>
                    <ul aria-label={`${company.name}の電話番号`} className="space-y-1">
                      {company.phoneNumbers.map((phoneNumber, index) => (
                        <li key={`${company.id}-${index}`} className="font-mono text-sm">
                          {phoneNumber}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setEditing(company)}>
                      編集
                    </Button>
                    <Button variant="destructive" onClick={() => setDeleting(company)}>
                      削除
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      {editing !== undefined ? (
        <CallerCompanyForm
          company={editing}
          industries={industries}
          onCancel={() => setEditing(undefined)}
          onSave={(draft) => onSave(editing?.id ?? null, draft)}
        />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          title={`${deleting.name}を削除しますか`}
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            void onDelete(deleting.id);
            setDeleting(null);
          }}
        />
      ) : null}
    </div>
  );
};
