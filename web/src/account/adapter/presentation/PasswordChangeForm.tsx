import { type FormEvent, useState } from 'react';
import { Alert, AlertDescription } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Label } from '../../../components/ui/Label';
import type { PasswordChangeState } from '../repository/useAccount';

export const MINIMUM_PASSWORD_LENGTH = 12;

export const PasswordChangeForm = ({
  state,
  onSubmit,
}: {
  readonly state: PasswordChangeState;
  readonly onSubmit: (currentPassword: string, newPassword: string) => void;
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (newPassword.length < MINIMUM_PASSWORD_LENGTH) {
      setLocalError(`新しいパスワードは ${MINIMUM_PASSWORD_LENGTH} 文字以上にしてください。`);
      return;
    }
    if (newPassword !== confirmation) {
      setLocalError('確認の入力が新しいパスワードと違います。');
      return;
    }
    setLocalError(null);
    onSubmit(currentPassword, newPassword);
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4" aria-label="パスワードの変更">
      <Label className="flex flex-col gap-2 text-[15px] font-bold text-text">
        <span>現在のパスワード</span>
        <Input
          aria-label="現在のパスワード"
          type="password"
          autoComplete="current-password"
          required
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
        />
      </Label>
      <Label className="flex flex-col gap-2 text-[15px] font-bold text-text">
        <span>新しいパスワード</span>
        <Input
          aria-label="新しいパスワード"
          type="password"
          autoComplete="new-password"
          required
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
      </Label>
      <Label className="flex flex-col gap-2 text-[15px] font-bold text-text">
        <span>新しいパスワード（確認）</span>
        <Input
          aria-label="新しいパスワード（確認）"
          type="password"
          autoComplete="new-password"
          required
          value={confirmation}
          onChange={(e) => setConfirmation(e.target.value)}
        />
      </Label>
      {localError === null ? null : (
        <Alert className="border-0 bg-danger-bg text-danger-fg">
          <AlertDescription>{localError}</AlertDescription>
        </Alert>
      )}
      {state.kind === 'failed' ? (
        <Alert className="border-0 bg-danger-bg text-danger-fg">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
      {state.kind === 'changed' ? (
        <Alert className="border-0 bg-soft text-on-soft">
          <AlertDescription>パスワードを変更しました。</AlertDescription>
        </Alert>
      ) : null}
      <Button type="submit" disabled={state.kind === 'submitting'}>
        {state.kind === 'submitting' ? '変更しています' : 'パスワードを変更'}
      </Button>
    </form>
  );
};
