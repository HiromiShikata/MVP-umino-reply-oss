import { ArrowLeft, Building2, ChevronDown, Plus, Power, X } from '@/shared/presentation/LucideIcons';
import { Alert, AlertDescription } from '../../../components/ui/Alert';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { PageHeader } from '../../../components/ui/PageHeader';
import { OrganizationChecks, type OrganizationOption } from './OrganizationChecks';

const fieldBoxClass =
  'flex min-h-12 items-center rounded-lg border border-line bg-surface px-3.5 text-[15px] font-normal text-text';

export type UserDetailViewProps = {
  readonly email: string;
  readonly displayName: string;
  readonly suspended: boolean;
  readonly roleId: string;
  readonly roles: readonly { readonly id: string; readonly name: string }[];
  readonly onRoleChange: (roleId: string) => void;
  readonly organizations: readonly OrganizationOption[];
  readonly organizationIds: readonly string[];
  readonly onToggleOrganization: (id: string) => void;
  readonly viewableIds: readonly string[];
  readonly onToggleViewable: (id: string) => void;
  readonly message: { readonly tone: 'error' | 'success'; readonly text: string } | null;
  readonly busy: boolean;
  readonly onToggleSuspension: () => void;
  readonly onSave: () => void;
  readonly backHref: string;
};

export const UserDetailView = (props: UserDetailViewProps) => {
  const viewable = props.organizations.filter((organization) => props.viewableIds.includes(organization.id));
  const addable = props.organizations.filter((organization) => !props.viewableIds.includes(organization.id));
  return (
    <div className="flex w-full max-w-[640px] flex-col gap-4 sm:gap-6">
      <div className="flex flex-col gap-2">
        <a href={props.backHref} className="inline-flex items-center gap-1 text-[15px] text-primary">
          <ArrowLeft aria-hidden="true" className="size-4" />
          利用者
        </a>
        <PageHeader
          title={props.displayName}
          actions={props.suspended ? <Badge variant="outline">利用停止中</Badge> : undefined}
        />
      </div>
      <Card className="flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex flex-col gap-2 text-[15px] font-bold">
          名前
          <div className={fieldBoxClass}>{props.displayName}</div>
        </div>
        <div className="flex flex-col gap-2 text-[15px] font-bold">
          メール
          <div className={`${fieldBoxClass} break-all`}>{props.email}</div>
        </div>
        <label className="flex flex-col gap-2 text-[15px] font-bold">
          ロール
          <span className={`${fieldBoxClass} relative`}>
            <select
              aria-label="ロール"
              className="w-full appearance-none bg-transparent pr-6 text-[15px] font-normal text-text outline-none"
              value={props.roleId}
              onChange={(event) => props.onRoleChange(event.target.value)}
            >
              {props.roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>
            <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3.5 size-4 text-muted" />
          </span>
        </label>
        <div className="flex flex-col gap-2 text-[15px] font-bold">
          所属組織
          <div className={`${fieldBoxClass} py-2`}>
            <OrganizationChecks
              label="所属組織"
              organizations={props.organizations}
              selected={props.organizationIds}
              onToggle={props.onToggleOrganization}
            />
          </div>
        </div>
      </Card>
      <Card className="flex flex-col gap-4 p-5 sm:p-6">
        <h2 className="text-lg font-bold">閲覧できる組織</h2>
        <ul className="flex flex-col">
          {viewable.map((organization) => (
            <li
              key={organization.id}
              className="flex min-h-12 flex-wrap items-center gap-3 border-b border-line py-2 text-[15px]"
            >
              <Building2 aria-hidden="true" className="size-4 text-muted" />
              <span className="min-w-0 flex-1 break-words">{organization.name}</span>
              <span className="whitespace-nowrap text-muted">下の組織も含む</span>
              <Button
                variant="ghost"
                size="sm"
                disabled={props.busy}
                aria-label={`${organization.name}を外す`}
                onClick={() => props.onToggleViewable(organization.id)}
              >
                <X aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
        {addable.length === 0 ? null : (
          <details className="flex flex-col gap-2">
            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 self-start rounded-lg border border-line px-4 text-[15px] font-bold">
              <Plus aria-hidden="true" className="size-4" />
              組織を追加
            </summary>
            <ul className="flex flex-col gap-1 pt-2">
              {addable.map((organization) => (
                <li key={organization.id}>
                  <Button
                    variant="outline"
                    className="w-full justify-start"
                    disabled={props.busy}
                    onClick={() => props.onToggleViewable(organization.id)}
                  >
                    <Building2 aria-hidden="true" />
                    {organization.name}
                  </Button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </Card>
      {props.message === null ? null : (
        <Alert variant={props.message.tone === 'error' ? 'destructive' : 'default'}>
          <AlertDescription>{props.message.text}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap justify-between gap-3">
        <Button variant="outline" className="text-danger-fg" disabled={props.busy} onClick={props.onToggleSuspension}>
          <Power aria-hidden="true" />
          {props.suspended ? '利用を再開' : '利用を停止'}
        </Button>
        <Button disabled={props.busy} onClick={props.onSave}>
          保存
        </Button>
      </div>
    </div>
  );
};
