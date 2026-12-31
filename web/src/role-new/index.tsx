import { useParams } from 'react-router';
import { useCurrentSession } from '../shell/adapter/repository/useCurrentSession';
import { RoleForm } from './adapter/presentation/RoleForm';
import { useRoleForm } from './adapter/repository/useRoleForm';
export const RoleNewPage = () => {
  const session = useCurrentSession();
  const { roleId } = useParams();
  const tenantId = session.kind === 'signedIn' ? session.user.tenantId : null;
  const repository = useRoleForm(tenantId, roleId);
  return (
    <RoleForm
      role={repository.role}
      held={session.kind === 'signedIn' ? session.user.permissions : []}
      message={repository.message}
      onSave={repository.save}
    />
  );
};
