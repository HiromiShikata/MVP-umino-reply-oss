import { useParams } from 'react-router';
import { AdminTenantDetail } from './adapter/presentation/AdminTenantDetail';
import { useAdminTenantDetail } from './adapter/repository/useAdminTenantDetail';
export const AdminTenantDetailPage = () => {
  const { tenantId } = useParams();
  const repository = useAdminTenantDetail(tenantId);
  return (
    <AdminTenantDetail
      {...repository}
      onStatus={repository.changeStatus}
      onResendOwnerInvitation={repository.resendOwnerInvitation}
      onRegisterPhoneNumber={repository.registerPhoneNumber}
      onRemovePhoneNumber={repository.removePhoneNumber}
    />
  );
};
