import { type FormEvent, useState } from 'react';
import type { RoleSummary } from '../../../../../src/contract/v1/dto';
import { Alert, AlertDescription } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Label } from '../../../components/ui/Label';

export const InviteForm = ({
  roles,
  error,
  onSubmit,
}: {
  readonly roles: readonly RoleSummary[];
  readonly error: string | null;
  readonly onSubmit: (email: string, roleId: string) => Promise<boolean | undefined>;
}) => {
  const [email, setEmail] = useState('');
  const [roleId, setRoleId] = useState(roles[0]?.id ?? '');
  const [sent, setSent] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const ok = await onSubmit(email.trim(), roleId);
    if (ok) {
      setSent(true);
      setEmail('');
    }
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-5" aria-label="利用者を招待">
      <Label className="flex flex-col gap-2 text-[15px] font-bold text-text">
        <span>メールアドレス</span>
        <Input
          aria-label="メールアドレス"
          type="email"
          required
          maxLength={254}
          value={email}
          onChange={(event) => {
            setSent(false);
            setEmail(event.target.value);
          }}
        />
      </Label>
      <Label className="flex flex-col gap-2 text-[15px] font-bold text-text">
        <span>ロール</span>
        <select
          aria-label="ロール"
          className="h-11 rounded-md border border-line bg-surface px-3 text-[15px]"
          value={roleId}
          onChange={(event) => setRoleId(event.target.value)}
        >
          {roles.map((role) => (
            <option key={role.id} value={role.id}>
              {role.name}
            </option>
          ))}
        </select>
      </Label>
      {error === null ? null : (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {sent ? (
        <Alert>
          <AlertDescription>{'招待のメールを送りました。'}</AlertDescription>
        </Alert>
      ) : null}
      {email.trim() === '' ? <p className="text-sm text-danger-fg">メールアドレスを入力してください</p> : null}
      <Button type="submit" disabled={email.trim() === '' || roleId === ''}>
        招待する
      </Button>
    </form>
  );
};
