import { ScreenState } from '../shared/presentation/ScreenState';
import { useCurrentSession } from '../shell/adapter/repository/useCurrentSession';
import { CallsPage } from './adapter/presentation/CallsPage';
import { useCalls } from './adapter/repository/useCalls';
import { buildCallsListViewModel } from './domain/callsViewModel';

const CallsPageContainer = ({ tenantId }: { readonly tenantId: string }) => {
  const calls = useCalls(tenantId);
  if (calls.kind === 'loading') {
    return <ScreenState kind="loading" />;
  }
  if (calls.kind === 'failed') {
    return (
      <ScreenState
        kind="failure"
        failure={{ status: calls.status, message: calls.message }}
        onReload={() => calls.reload()}
        onBack={() => window.history.back()}
      />
    );
  }
  return <CallsPage view={buildCallsListViewModel(calls.calls)} />;
};

export const CallsRoute = () => {
  const session = useCurrentSession();
  if (session.kind === 'loading') {
    return <ScreenState kind="loading" />;
  }
  if (session.kind !== 'signedIn' || session.user.tenantId === null) {
    return <p className="p-6 text-muted">テナントに所属していないため、通話を表示できません。</p>;
  }
  return <CallsPageContainer tenantId={session.user.tenantId} />;
};

export { CallsRoute as CallsPage };
export default CallsRoute;
