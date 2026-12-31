import type { OrganizationRepository } from '../adapter-interface/repository/OrganizationRepository';
import { failure, type Result, success } from '../Result';

export const tenantOrganizationCheck = async (
  organizationRepository: Pick<OrganizationRepository, 'listByTenant'>,
  tenantId: string,
  organizationId: string | null,
): Promise<Result<string | null>> => {
  if (organizationId === null) return success(null);
  const organizations = await organizationRepository.listByTenant(tenantId);
  if (!organizations.some(({ id }) => id === organizationId)) {
    return failure({ code: 'invalid_input', message: '担当の組織が、このテナントにありません。' });
  }
  return success(organizationId);
};
