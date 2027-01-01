import { type FormEvent, useState } from 'react';
import { Alert, AlertDescription } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Label } from '../../../components/ui/Label';
import { MINIMUM_PASSWORD_LENGTH } from './passwordRule';

export const InvitationForm = ({
  email,
  busy,
  error,
  onSubmit,
}: {
  readonly email: string;
  readonly busy: boolean;
  readonly error: string | null;
  readonly onSubmit: (displayName: string, password: string) => void;
}) => {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit(name.trim(), password);
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-5" aria-label="招待の受け入れ">
      <Label className="flex flex-col gap-2 text-[15px] font-bold text-text">
        <span>メールアドレス</span>
        <output
          aria-label="メールアドレス"
          className="block w-full break-all rounded-md border border-line bg-soft px-3 py-2 font-normal"
        >
          {email}
        </output>
      </Label>
      <Label className="flex flex-col gap-2 text-[15px] font-bold text-text">
        <span>名前</span>
        <Input aria-label="名前" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      </Label>
      <Label className="flex flex-col gap-2 text-[15px] font-bold text-text">
        <span>{`パスワード（${MINIMUM_PASSWORD_LENGTH} 文字以上）`}</span>
        <Input
          aria-label="パスワード"
          type="password"
          autoComplete="new-password"
          required
          minLength={MINIMUM_PASSWORD_LENGTH}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Label>
      {error === null ? null : (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" disabled={busy} className="w-full">
        {busy ? '参加しています' : '参加'}
      </Button>
    </form>
  );
};
