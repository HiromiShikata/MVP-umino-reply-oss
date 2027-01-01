import { Navigate, useNavigate } from 'react-router';
import { Lock, LogOut } from '@/shared/presentation/LucideIcons';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/Dialog';
import { PageHeader } from '../components/ui/PageHeader';
import { ScreenState } from '../shared/presentation/ScreenState';
import { signOutRequest } from '../shell/adapter/repository/useCurrentSession';
import { AccountProfileForm } from './adapter/presentation/AccountProfileForm';
import { PasswordChangeForm } from './adapter/presentation/PasswordChangeForm';
import { useAccount, usePasswordChange, useProfileUpdate } from './adapter/repository/useAccount';

export const AccountPage = () => {
  const { state: account, reload } = useAccount();
  const passwordChange = usePasswordChange();
  const profileUpdate = useProfileUpdate();
  const navigate = useNavigate();
  if (account.kind === 'unauthenticated') {
    return <Navigate to="/login" replace />;
  }
  const signOut = async () => {
    await signOutRequest();
    navigate('/login', { replace: true });
  };
  return (
    <div className="flex w-full max-w-[640px] flex-col gap-4 sm:gap-6">
      <PageHeader title="アカウント" />
      {account.kind === 'loading' ? <ScreenState kind="loading" /> : null}
      {account.kind === 'loaded' ? (
        <AccountProfileForm
          displayName={account.user.displayName}
          email={account.user.email}
          state={profileUpdate.state}
          onSubmit={profileUpdate.updateProfile}
        />
      ) : null}
      {account.kind === 'failed' ? (
        <ScreenState
          kind="failure"
          failure={{ status: account.status, message: account.message }}
          onReload={() => void reload()}
          onBack={() => window.history.back()}
        />
      ) : null}
      <Card className="flex items-center justify-between gap-4 p-5 sm:p-6">
        <h2 className="whitespace-nowrap text-lg font-bold">パスワード</h2>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="secondary">
              <Lock aria-hidden="true" />
              変更
            </Button>
          </DialogTrigger>
          <DialogContent aria-describedby={undefined}>
            <DialogHeader>
              <DialogTitle>パスワードの変更</DialogTitle>
            </DialogHeader>
            <PasswordChangeForm state={passwordChange.state} onSubmit={passwordChange.changePassword} />
          </DialogContent>
        </Dialog>
      </Card>
      <Button variant="secondary" className="w-full" onClick={signOut}>
        <LogOut aria-hidden="true" />
        ログアウト
      </Button>
    </div>
  );
};
