import { AdminTenantList } from './adapter/presentation/AdminTenantList';
import { useAdminTenants } from './adapter/repository/useAdminTenants';
export const AdminTenantsPage = () => {
  const repository = useAdminTenants();
  return <AdminTenantList {...repository} onCreate={repository.create} />;
};
