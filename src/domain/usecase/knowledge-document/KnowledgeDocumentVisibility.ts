import type { Organization } from '../../entity/organization/Organization';
import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import { expandWithDescendants } from '../../policy/ViewableOrganization';
import type { OrganizationRepository } from '../adapter-interface/repository/OrganizationRepository';
import type { UserViewableOrganizationRepository } from '../adapter-interface/repository/UserViewableOrganizationRepository';

export interface OrganizationScopeDeps {
  readonly organizationRepository: OrganizationRepository;
  readonly userViewableOrganizationRepository: UserViewableOrganizationRepository;
}

export const viewableOrganizations = async (
  deps: OrganizationScopeDeps,
  actor: AuthenticatedActor,
): Promise<{ readonly organizations: Organization[]; readonly visibleIds: ReadonlySet<string> | null }> => {
  if (actor.tenantId === null) {
    return { organizations: [], visibleIds: new Set() };
  }
  const organizations = await deps.organizationRepository.listByTenant(actor.tenantId);
  if (actor.roleKind === 'owner') {
    return { organizations, visibleIds: null };
  }
  const roots = await deps.userViewableOrganizationRepository.listOrganizationIdsByUser(actor.userId);
  return { organizations, visibleIds: new Set(expandWithDescendants(organizations, roots)) };
};

export const isKnowledgeDocumentVisible = (
  document: { readonly organizationId: string | null },
  visibleIds: ReadonlySet<string> | null,
): boolean => document.organizationId === null || visibleIds === null || visibleIds.has(document.organizationId);
