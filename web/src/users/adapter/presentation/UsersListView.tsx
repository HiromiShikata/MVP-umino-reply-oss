import type { ReactNode } from 'react';
import { Building2, Search, Upload, UserPlus, Users } from '@/shared/presentation/LucideIcons';
import type {
  InvitationListItem,
  OrganizationSummary,
  RoleSummary,
  UserListItem,
} from '../../../../../src/contract/v1/dto';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../../../components/ui/Dialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Input } from '../../../components/ui/Input';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Tabs, TabsList, TabsTrigger } from '../../../components/ui/Tabs';
import { formatJapanTime } from './format';
import { InviteForm } from './InviteForm';

export type UsersTab = 'users' | 'invitations';

const tabTriggerClass =
  'h-auto flex-none rounded-none border-b-[3px] border-transparent bg-transparent px-0.5 pt-2 pb-3 text-[15px] font-normal text-muted shadow-none data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:font-bold data-[state=active]:text-text data-[state=active]:shadow-none';

const toolbarFieldClass =
  'flex min-h-12 w-full items-center gap-2.5 rounded-lg border border-line bg-surface px-3.5 text-[15px] text-muted';

export type UsersListViewProps = {
  readonly tab: UsersTab;
  readonly onTabChange: (tab: UsersTab) => void;
  readonly userCount: number;
  readonly invitations: readonly InvitationListItem[];
  readonly users: readonly UserListItem[];
  readonly roles: readonly RoleSummary[];
  readonly organizations: readonly OrganizationSummary[];
  readonly query: string;
  readonly onQueryChange: (query: string) => void;
  readonly organizationId: string;
  readonly onOrganizationChange: (organizationId: string) => void;
  readonly inviteError: string | null;
  readonly onInvite: (email: string, roleId: string) => Promise<boolean | undefined>;
  readonly userHref: (userId: string) => string;
  readonly importHref: string;
};

export const UsersListView = (props: UsersListViewProps) => (
  <div className="flex w-full flex-col gap-4 sm:gap-6">
    <PageHeader
      title="利用者"
      actions={
        <div className="flex flex-wrap gap-3">
          <a
            href={props.importHref}
            className="inline-flex min-h-11 items-center gap-2 rounded-md border border-line bg-surface px-5 text-[15px] font-medium"
          >
            <Upload aria-hidden="true" className="size-4" />
            アップロード
          </a>
          <Dialog>
            <DialogTrigger asChild>
              <Button>
                <UserPlus aria-hidden="true" />
                招待
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>利用者を招待</DialogTitle>
              </DialogHeader>
              <InviteForm roles={props.roles} error={props.inviteError} onSubmit={props.onInvite} />
            </DialogContent>
          </Dialog>
        </div>
      }
    />
    <Tabs value={props.tab} onValueChange={(value) => props.onTabChange(value as UsersTab)}>
      <TabsList className="h-auto w-full justify-start gap-7 rounded-none border-b border-line bg-transparent p-0">
        <TabsTrigger value="users" className={tabTriggerClass}>
          利用者 {props.userCount}
        </TabsTrigger>
        <TabsTrigger value="invitations" className={tabTriggerClass}>
          招待中 {props.invitations.length}
        </TabsTrigger>
      </TabsList>
    </Tabs>
    {props.tab === 'users' ? <UserTable {...props} /> : <InvitationTable invitations={props.invitations} />}
  </div>
);

const UserTable = ({
  users,
  organizations,
  query,
  onQueryChange,
  organizationId,
  onOrganizationChange,
  userHref,
}: UsersListViewProps) => (
  <>
    <div className="flex flex-col gap-3 sm:flex-row">
      <div className={toolbarFieldClass}>
        <Search aria-hidden="true" className="size-4 shrink-0" />
        <Input
          aria-label="名前・メール"
          placeholder="名前・メール"
          className="h-auto border-0 px-0 py-0 text-[15px] text-text shadow-none focus-visible:ring-0"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        />
      </div>
      <div className={toolbarFieldClass}>
        <Building2 aria-hidden="true" className="size-4 shrink-0" />
        <select
          aria-label="組織"
          className="w-full min-w-0 appearance-none truncate bg-transparent text-[15px] text-text outline-none"
          value={organizationId}
          onChange={(event) => onOrganizationChange(event.target.value)}
        >
          <option value="">すべての組織</option>
          {organizations.map((organization) => (
            <option key={organization.id} value={organization.id}>
              {organization.name}
            </option>
          ))}
        </select>
      </div>
    </div>
    {users.length === 0 ? (
      <EmptyState icon={<Users aria-hidden="true" />} title="利用者がいません" />
    ) : (
      <>
        <ul className="flex flex-col gap-3 sm:hidden">
          {users.map((user) => (
            <li key={user.id}>
              <Card className="p-4">
                <a href={userHref(user.id)} className="flex flex-col gap-1">
                  <strong>{user.displayName}</strong>
                  <span className="text-[15px] text-muted">{user.email}</span>
                  <span className="text-[15px]">ロール: {user.roleName}</span>
                  <span className="text-[15px]">所属: {user.organizationNames.join('、') || 'なし'}</span>
                  {user.status === 'suspended' ? <span className="text-[15px] text-danger-fg">利用停止中</span> : null}
                </a>
              </Card>
            </li>
          ))}
        </ul>
        <div className="hidden overflow-hidden rounded-xl border border-line bg-surface sm:block">
          <table className="w-full border-collapse text-left text-[15px]">
            <thead>
              <tr className="border-b border-line text-muted">
                <th className="px-3 py-2.5 font-bold">利用者</th>
                <th className="px-3 py-2.5 font-bold">ロール</th>
                <th className="px-3 py-2.5 font-bold">所属組織</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-b border-line">
                  <td className="px-3 py-3">
                    <a href={userHref(user.id)} className="flex flex-col">
                      <strong>{user.displayName}</strong>
                      <span className="text-muted">{user.email}</span>
                    </a>
                  </td>
                  <td className="px-3 py-3">{user.roleName}</td>
                  <td className="px-3 py-3">{user.organizationNames.join('、') || 'なし'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    )}
  </>
);

const InvitationTable = ({ invitations }: { readonly invitations: readonly InvitationListItem[] }): ReactNode =>
  invitations.length === 0 ? (
    <EmptyState icon={<UserPlus aria-hidden="true" />} title="招待中の利用者はいません" />
  ) : (
    <ul className="flex flex-col gap-3">
      {invitations.map((invitation) => (
        <li key={invitation.id}>
          <Card className="flex flex-col gap-1 p-4">
            <strong className="break-all">{invitation.email}</strong>
            <span className="text-[15px]">ロール: {invitation.roleName}</span>
            <span className="text-[15px] text-muted">
              {invitation.status === 'expired' ? '期限切れ' : '期限'}: {formatJapanTime(invitation.expiresAt)}
            </span>
          </Card>
        </li>
      ))}
    </ul>
  );
