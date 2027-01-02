import { useCallback, useRef } from 'react';
import { Navigate } from 'react-router';
import { COMPANY_LOGO_SRC, COMPANY_NAME } from '@/shared/companyBranding';
import { PRODUCT_NAME } from '@/shared/productName';
import { Alert, AlertDescription } from '../components/ui/Alert';
import { Card } from '../components/ui/Card';
import { GoogleSignInArea } from './adapter/presentation/GoogleSignInArea';
import { LoginForm } from './adapter/presentation/LoginForm';
import { useGoogleIdentityButton } from './adapter/repository/useGoogleIdentityButton';
import { useGoogleClientId, useGoogleCredential } from './adapter/repository/useGoogleSignIn';
import { useSignIn } from './adapter/repository/useSignIn';

export const LoginPage = ({ enableGoogleSignIn = false }: { readonly enableGoogleSignIn?: boolean }) => {
  const { state, signIn } = useSignIn();
  const google = useGoogleCredential();
  const googleClientId = useGoogleClientId(enableGoogleSignIn);
  const container = useRef<HTMLDivElement>(null);
  const { signInWithCredential } = google;
  const onCredential = useCallback((idToken: string) => void signInWithCredential(idToken), [signInWithCredential]);
  useGoogleIdentityButton(container, enableGoogleSignIn ? googleClientId : null, onCredential);
  if (state.kind === 'signedIn' || (enableGoogleSignIn && google.state.kind === 'signedIn')) {
    return <Navigate to="/account" replace />;
  }
  return (
    <main className="flex min-h-screen items-center justify-center p-4 sm:p-6">
      <Card className="flex w-full max-w-[420px] flex-col gap-5 p-6">
        <div className="flex flex-col items-center gap-3">
          <img src={COMPANY_LOGO_SRC} alt={COMPANY_NAME} className="w-60 max-w-full" />
          <h1 className="text-2xl font-bold">{PRODUCT_NAME}</h1>
        </div>
        <LoginForm state={state} onSubmit={signIn} />
        {googleClientId === undefined || googleClientId === null ? null : (
          <>
            <div className="flex items-center gap-3 text-[15px] text-muted">
              <span className="h-px flex-1 bg-line" />
              または
              <span className="h-px flex-1 bg-line" />
            </div>
            <GoogleSignInArea ref={container} />
          </>
        )}
        {enableGoogleSignIn && google.state.kind === 'failed' ? (
          <Alert variant="destructive">
            <AlertDescription>{google.state.message}</AlertDescription>
          </Alert>
        ) : null}
      </Card>
    </main>
  );
};
