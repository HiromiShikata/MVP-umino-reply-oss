import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  BookOpen,
  ChevronLeft,
  History,
  MessageSquare,
  Phone,
  Settings2,
  Shield,
  Users,
} from '@/shared/presentation/LucideIcons';
import type { RoleSummary } from '../../../../../src/contract/v1/dto';
import type { Permission } from '../../../../../src/domain/entity/permission/Permission';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Switch } from '../../../components/ui/Switch';
import { permissionChoicesFor } from '../../../roles/domain/RolePermissionChoices';

const labels: Record<Permission, string> = {
  InquiryHandling: '問い合わせ対応',
  CallRecordManagement: '通話記録の管理',
  KnowledgeManagement: '回答情報の管理',
  UserOrganizationManagement: '利用者と組織の管理',
  RoleManagement: 'ロールの管理',
  ResponseSettings: '応答の設定',
  AuditLogViewing: '操作記録の閲覧',
};
const icons: Record<Permission, typeof Users> = {
  InquiryHandling: MessageSquare,
  CallRecordManagement: Phone,
  KnowledgeManagement: BookOpen,
  UserOrganizationManagement: Users,
  RoleManagement: Shield,
  ResponseSettings: Settings2,
  AuditLogViewing: History,
};
export const RoleForm = ({
  role,
  held,
  message,
  onSave,
}: {
  readonly role: RoleSummary | null;
  readonly held: readonly Permission[];
  readonly message: string | null;
  readonly onSave: (id: string | null, name: string, permissions: readonly Permission[]) => Promise<boolean>;
}) => {
  const navigate = useNavigate();
  const [name, setName] = useState(role?.name ?? '');
  const [selected, setSelected] = useState<Permission[]>([...(role?.permissions ?? [])]);
  useEffect(() => {
    setName(role?.name ?? '');
    setSelected([...(role?.permissions ?? [])]);
  }, [role]);
  const choices = permissionChoicesFor(held, selected, { kind: role?.kind ?? 'custom' });
  return (
    <div className="space-y-4">
      <button type="button" className="flex items-center gap-1 text-muted" onClick={() => navigate('/roles')}>
        <ChevronLeft className="size-4" />
        ロール
      </button>
      <PageHeader title={role ? 'ロールを編集' : 'ロールを作成'} />
      {message ? (
        <p role="alert" className="text-danger-fg">
          {message}
        </p>
      ) : null}
      <section className="space-y-5 rounded-xl border border-line bg-surface p-6">
        <div className="flex flex-col gap-2 font-bold">
          <span>ロール名</span>
          <Input aria-label="ロール名" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} />
          {name.trim() === '' ? <p className="text-sm font-normal text-danger-fg">ロール名を入力してください</p> : null}
        </div>
        <div>
          <h2 className="mb-3 text-lg font-bold">できること</h2>
          <div className="grid gap-x-5 md:grid-cols-2">
            {choices.map((choice) => {
              const Icon = icons[choice.permission];
              return (
                <div key={choice.permission} className="flex min-h-12 items-center gap-2 border-b border-line">
                  <Icon className="size-4" />
                  <span className="flex-1">{labels[choice.permission]}</span>
                  <Switch
                    aria-label={labels[choice.permission]}
                    checked={choice.selected}
                    disabled={!choice.selectable}
                    onCheckedChange={() =>
                      setSelected((current) =>
                        current.includes(choice.permission)
                          ? current.filter((value) => value !== choice.permission)
                          : [...current, choice.permission],
                      )
                    }
                  />
                </div>
              );
            })}
          </div>
        </div>
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={() => navigate('/roles')}>
            キャンセル
          </Button>
          <Button disabled={!name.trim()} onClick={() => void onSave(role?.id ?? null, name.trim(), selected)}>
            {role ? '保存' : '作成'}
          </Button>
        </div>
      </section>
    </div>
  );
};
