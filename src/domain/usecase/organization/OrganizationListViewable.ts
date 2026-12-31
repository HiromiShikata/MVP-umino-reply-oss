import type { Organization } from '../../entity/organization/Organization';
import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import { expandWithDescendants } from '../../policy/ViewableOrganization';
import type { OrganizationRepository } from '../adapter-interface/repository/OrganizationRepository';
import type { UserViewableOrganizationRepository } from '../adapter-interface/repository/UserViewableOrganizationRepository';

export const organizationListViewable =
  (deps: {
    readonly organizationRepository: OrganizationRepository;
    readonly userViewableOrganizationRepository: UserViewableOrganizationRepository;
  }) =>
  async (actor: AuthenticatedActor): Promise<Organization[]> => {
    if (actor.tenantId === null) {
      return [];
    }
    const organizations = await deps.organizationRepository.listByTenant(actor.tenantId);
    if (actor.roleKind === 'owner') {
      return organizations;
    }
    const roots = await deps.userViewableOrganizationRepository.listOrganizationIdsByUser(actor.userId);
    const visible = new Set(expandWithDescendants(organizations, roots));
    return organizations.filter((organization) => visible.has(organization.id));
  };
