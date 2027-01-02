import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { IndustrySummary } from '../../../../../src/contract/v1/dto';
import { Button } from '../../../components/ui/Button';
import { Card, CardContent } from '../../../components/ui/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { PageHeader } from '../../../components/ui/PageHeader';
import { ScreenState, screenEmptyIcon } from '../../../shared/presentation/ScreenState';
import type { IndustryDraft } from '../../domain/IndustryDraft';
import { IndustryForm } from './IndustryForm';

export const IndustryList = ({
  industries,
  loading,
  message,
  status = 500,
  reload,
  onSave,
  onDelete,
}: {
  readonly industries: readonly IndustrySummary[];
  readonly loading: boolean;
  readonly message: string | null;
  readonly status?: number;
  readonly reload?: () => Promise<void>;
  readonly onSave: (id: string | null, draft: IndustryDraft) => Promise<boolean>;
  readonly onDelete: (id: string) => Promise<boolean>;
}) => {
  const navigate = useNavigate();
  const EmptyIcon = screenEmptyIcon;
  const [editing, setEditing] = useState<IndustrySummary | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<IndustrySummary | null>(null);
  if (loading)
    return (
      <>
        <PageHeader title="業種" />
        <ScreenState kind="loading" />
      </>
    );
  return (
    <div className="space-y-6">
      <PageHeader title="業種" actions={<Button onClick={() => setEditing(null)}>業種を追加</Button>} />
      <nav className="flex gap-2 border-b border-line" aria-label="会社と業種">
        <Button variant="ghost" onClick={() => navigate('/caller-companies')}>
          会社
        </Button>
        <Button variant="default" onClick={() => navigate('/industries')}>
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
      {industries.length === 0 ? (
        <EmptyState icon={<EmptyIcon />} title="業種が登録されていません" />
      ) : (
        <Card>
          <CardContent className="p-0">
            <ul>
              {industries.map((industry) => (
                <li
                  key={industry.id}
                  className="flex items-center justify-between gap-4 border-b border-line p-5 last:border-0"
                >
                  <span className="font-bold">{industry.name}</span>
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setEditing(industry)}>
                      変更
                    </Button>
                    <Button variant="destructive" onClick={() => setDeleting(industry)}>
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
        <IndustryForm
          industry={editing}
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
