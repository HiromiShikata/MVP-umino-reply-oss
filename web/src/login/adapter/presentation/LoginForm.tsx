import { type FormEvent, useState } from 'react';
import { Alert, AlertDescription } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Label } from '../../../components/ui/Label';
import type { SignInState } from '../repository/useSignIn';

export const LoginForm = ({
  state,
  onSubmit,
}: {
  readonly state: SignInState;
  readonly onSubmit: (email: string, password: string) => void;
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit(email.trim(), password);
  };
  const submitting = state.kind === 'submitting';
  return (
    <form onSubmit={submit} className="flex flex-col gap-5" aria-label="ログイン">
      <Label className="flex flex-col gap-2 text-[15px] font-bold text-text">
        <span>メールアドレス</span>
        <Input
          aria-label="メールアドレス"
          type="email"
          name="email"
          autoComplete="username"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </Label>
      <Label className="flex flex-col gap-2 text-[15px] font-bold text-text">
        <span>パスワード</span>
        <Input
          aria-label="パスワード"
          type="password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </Label>
      {state.kind === 'failed' ? (
        <Alert className="border-0 bg-danger-bg text-danger-fg">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
      <Button type="submit" disabled={submitting} className="w-full">
        {submitting ? '確認しています' : 'ログイン'}
      </Button>
    </form>
  );
};
