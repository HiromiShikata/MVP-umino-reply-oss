import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeftRight, BookOpen, ChevronLeft, MessageSquare, Phone, Users } from '@/shared/presentation/LucideIcons';
import type { TenantAiUsage, TenantDetailResponse, TenantSummary } from '../../../../../src/contract/v1/dto';
import { TenantStatusBadge } from '../../../admin-tenants/adapter/presentation/TenantStatusBadge';
import { tenantStatusAction } from '../../../admin-tenants/domain/TenantUsageLabel';
import { Button } from '../../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Input } from '../../../components/ui/Input';
import { PageHeader } from '../../../components/ui/PageHeader';
import { ScreenState } from '../../../shared/presentation/ScreenState';
import type { TenantUsage } from '../repository/useAdminTenantDetail';

const formatCallDuration = (seconds: number): string => {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}分${remainingSeconds}秒`;
};

const usageItems: ReadonlyArray<{ key: keyof TenantUsage; label: string; icon: React.ReactNode }> = [
  { key: 'users', label: '利用者', icon: <Users className="size-5" /> },
  { key: 'inquiries', label: '問い合わせ', icon: <MessageSquare className="size-5" /> },
  { key: 'calls', label: '通話', icon: <Phone className="size-5" /> },
  { key: 'callDurationSeconds', label: '通話時間', icon: <Phone className="size-5" /> },
  { key: 'answerDocuments', label: '回答情報', icon: <BookOpen className="size-5" /> },
];

export const AdminTenantDetail = ({
  tenant,
  phoneNumbers,
  onRegisterPhoneNumber,
  onRemovePhoneNumber,
  usage,
  aiUsage,
  message,
  onStatus,
  expiredOwnerInvitation,
  resendingOwnerInvitation,
  onResendOwnerInvitation,
  status = 500,
  loading = false,
  reload,
}: {
  readonly tenant: TenantSummary | null;
  readonly phoneNumbers: readonly { readonly id: string; readonly phoneNumber: string }[];
  readonly onRegisterPhoneNumber: (phoneNumber: string) => void;
  readonly onRemovePhoneNumber: (phoneLineId: string) => void;
  readonly usage: TenantUsage | null;
  readonly aiUsage: TenantAiUsage | null;
  readonly message: string | null;
  readonly onStatus: (status: 'active' | 'suspended') => Promise<void>;
  readonly expiredOwnerInvitation: TenantDetailResponse['expiredOwnerInvitation'];
  readonly resendingOwnerInvitation: boolean;
  readonly onResendOwnerInvitation: () => Promise<void>;
  readonly status?: number;
  readonly loading?: boolean;
  readonly reload?: () => Promise<void>;
}) => {
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState('');
  if (!tenant || !usage || !aiUsage) {
    return (
      <div className="space-y-6">
        <PageHeader title="テナント" />
        {message ? (
          <ScreenState
            kind="failure"
            failure={{ status, message }}
            onReload={() => void reload?.()}
            onBack={() => window.history.back()}
          />
        ) : loading ? (
          <ScreenState kind="loading" />
        ) : null}
      </div>
    );
  }
  const action = tenantStatusAction(tenant.status);
  const ratio = Math.min(100, Math.round((aiUsage.monthYen / aiUsage.capYen) * 100));
  return (
    <div className="space-y-6">
      <button type="button" className="flex items-center gap-1 text-muted" onClick={() => navigate('/admin/tenants')}>
        <ChevronLeft className="size-4" />
        テナント
      </button>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{tenant.name}</h1>
        <TenantStatusBadge status={tenant.status} />
      </div>
      {message ? (
        <p role="alert" className="text-danger-fg">
          {message}
        </p>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>利用量</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-6 sm:grid-cols-5">
            {usageItems.map((item) => (
              <div key={item.key}>
                <dt className="flex items-center gap-2 text-muted">
                  {item.icon}
                  {item.label}
                </dt>
                <dd className="text-2xl font-bold">
                  {item.key === 'callDurationSeconds' ? formatCallDuration(usage[item.key]) : usage[item.key]}
                </dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
      {expiredOwnerInvitation ? (
        <Card>
          <CardHeader>
            <CardTitle role="heading" aria-level={2}>
              Owner の招待
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="break-all">{expiredOwnerInvitation.email}</p>
            <p className="text-muted">期限切れ</p>
            <Button
              type="button"
              variant="outline"
              disabled={resendingOwnerInvitation}
              onClick={() => void onResendOwnerInvitation()}
            >
              招待を送り直す
            </Button>
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle role="heading" aria-level={2}>
            電話番号
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <label htmlFor="tenant-phone-number" className="flex flex-col gap-2">
            電話番号
            <Input
              id="tenant-phone-number"
              value={phoneNumber}
              onChange={(event) => setPhoneNumber(event.target.value)}
            />
          </label>
          <Button
            type="button"
            onClick={() => {
              onRegisterPhoneNumber(phoneNumber);
              setPhoneNumber('');
            }}
          >
            番号を登録
          </Button>
          {phoneNumbers.map((line) => (
            <div key={line.id} className="flex items-center justify-between border-t border-line pt-3">
              <span>{line.phoneNumber}</span>
              <Button type="button" variant="outline" onClick={() => onRemovePhoneNumber(line.id)}>
                外す
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>今月の AI 利用料</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p>
            <span className="text-2xl font-bold">¥{aiUsage.monthYen.toLocaleString('ja-JP')}</span>
            <span className="ml-2 text-muted">/ 上限 ¥{aiUsage.capYen.toLocaleString('ja-JP')}</span>
          </p>
          <div
            role="progressbar"
            aria-label="今月の AI 利用料"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={ratio}
            className="h-2 w-full overflow-hidden rounded-full bg-soft"
          >
            <div className="h-full bg-primary" style={{ width: `${ratio}%` }} />
          </div>
          <div className="border-t border-line pt-4">
            <p className="text-muted">上限に達したら</p>
            <p className="mt-2 flex items-center gap-2 font-bold text-[#854A00]">
              <ArrowLeftRight className="size-5" />
              担当者への引き継ぎのみ
            </p>
          </div>
        </CardContent>
      </Card>
      <div className="flex justify-end">
        <Button variant="outline" className="text-danger-fg" onClick={() => setConfirm(true)}>
          {action.label}
        </Button>
      </div>
      {confirm ? (
        <ConfirmDialog
          title={`${action.label}しますか`}
          onCancel={() => setConfirm(false)}
          onConfirm={() => {
            void onStatus(action.nextStatus);
            setConfirm(false);
          }}
        />
      ) : null}
    </div>
  );
};
