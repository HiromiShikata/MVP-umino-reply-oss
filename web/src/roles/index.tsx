import { useCurrentSession } from '../shell/adapter/repository/useCurrentSession';
import { RoleList } from './adapter/presentation/RoleList';
import { useRoles } from './adapter/repository/useRoles';
export const RolesPage = () => {
  const session = useCurrentSession();
  const tenantId = session.kind === 'signedIn' ? session.user.tenantId : null;
  const repository = useRoles(tenantId);
  return <RoleList {...repository} onDelete={repository.remove} />;
};
