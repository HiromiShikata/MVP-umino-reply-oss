import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import { inquiryHandlingUsers, inquiryViewableOrganizationIds } from '../../policy/InquiryVisibility';
import type { InquiryRepository } from '../adapter-interface/repository/InquiryRepository';
import type { OrganizationRepository } from '../adapter-interface/repository/OrganizationRepository';
import type { UserViewableOrganizationRepository } from '../adapter-interface/repository/UserViewableOrganizationRepository';

export interface InquiryDependencies {
  readonly inquiryRepository: InquiryRepository;
  readonly organizationRepository: OrganizationRepository;
  readonly userViewableOrganizationRepository: UserViewableOrganizationRepository;
}

export const inquiryOrganizationIds = async (deps: InquiryDependencies, actor: AuthenticatedActor) => {
  const organizations = await deps.organizationRepository.listByTenant(actor.tenantId ?? '');
  const roots = await deps.userViewableOrganizationRepository.listOrganizationIdsByUser(actor.userId);
  return inquiryViewableOrganizationIds({ actor, organizations, viewableOrganizationIds: roots });
};

export const inquiryCandidates = async (
  deps: InquiryDependencies,
  tenantId: string,
  inquiryOrganizationId: string | null,
) => {
  const organizations = await deps.organizationRepository.listByTenant(tenantId);
  return inquiryHandlingUsers({
    users: await deps.inquiryRepository.listHandlingUsers(tenantId),
    organizations,
    inquiryOrganizationId,
  });
};
