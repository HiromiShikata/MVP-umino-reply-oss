import { useCurrentSession } from '../shell/adapter/repository/useCurrentSession';
import { OrganizationManagement } from './adapter/presentation/OrganizationManagement';
import { useOrganizations } from './adapter/repository/useOrganizations';
export const OrganizationsPage = () => {
  const session = useCurrentSession();
  const tenantId = session.kind === 'signedIn' ? session.user.tenantId : null;
  const repository = useOrganizations(tenantId);
  const onWrite = (method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown) =>
    repository.write(method, tenantId ? `/tenants/${tenantId}${path}` : path, body);
  return <OrganizationManagement {...repository} onWrite={onWrite} />;
};
