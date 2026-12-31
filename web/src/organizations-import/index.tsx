import { useCurrentSession } from '../shell/adapter/repository/useCurrentSession';
import { OrganizationImportManagement } from './adapter/presentation/OrganizationImportManagement';
import { useOrganizationImport } from './adapter/repository/useOrganizationImport';
export const OrganizationsImportPage = () => {
  const session = useCurrentSession();
  const tenantId = session.kind === 'signedIn' ? session.user.tenantId : null;
  const repository = useOrganizationImport(tenantId);
  return <OrganizationImportManagement {...repository} onSubmit={repository.submit} />;
};
