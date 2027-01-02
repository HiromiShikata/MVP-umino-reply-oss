import { useCurrentSession } from '../shell/adapter/repository/useCurrentSession';
import { CallerCompanyList } from './adapter/presentation/CallerCompanyList';
import { useCallerCompanies } from './adapter/repository/useCallerCompanies';

export const CallerCompaniesPage = () => {
  const session = useCurrentSession();
  const tenantId = session.kind === 'signedIn' ? session.user.tenantId : null;
  const repository = useCallerCompanies(tenantId);
  return <CallerCompanyList {...repository} onSave={repository.save} onDelete={repository.remove} />;
};
