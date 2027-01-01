import { type FormEvent, useState } from 'react';
import { Alert, AlertDescription } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { Label } from '../../../components/ui/Label';
import type { ProfileUpdateState } from '../repository/useAccount';

export const AccountProfileForm = ({
  displayName,
  email,
  state,
  onSubmit,
}: {
  readonly displayName: string;
  readonly email: string;
  readonly state: ProfileUpdateState;
  readonly onSubmit: (displayName: string, email: string) => void;
}) => {
  const [name, setName] = useState(displayName);
  const [address, setAddress] = useState(email);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit(name.trim(), address.trim());
  };
  return (
    <Card className="p-5 sm:p-6">
      <form onSubmit={submit} className="flex flex-col gap-5" aria-label="アカウント">
        <Label className="flex flex-col gap-2 text-[15px] font-bold text-text">
          <span>名前</span>
          <Input aria-label="名前" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        </Label>
        <Label className="flex flex-col gap-2 text-[15px] font-bold text-text">
          <span>メールアドレス</span>
          <Input
            aria-label="メールアドレス"
            type="email"
            required
            maxLength={254}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </Label>
        {state.kind === 'failed' ? (
          <Alert className="border-0 bg-danger-bg text-danger-fg">
            <AlertDescription>{state.message}</AlertDescription>
          </Alert>
        ) : null}
        {state.kind === 'changed' ? (
          <Alert className="border-0 bg-soft text-on-soft">
            <AlertDescription>保存しました。</AlertDescription>
          </Alert>
        ) : null}
        <Button type="submit" className="self-end" disabled={state.kind === 'submitting'}>
          保存
        </Button>
      </form>
    </Card>
  );
};
