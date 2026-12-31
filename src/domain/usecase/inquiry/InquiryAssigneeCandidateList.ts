import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { InquiryDependencies } from './inquirySupport';
import { inquiryCandidates, inquiryOrganizationIds } from './inquirySupport';
export const inquiryAssigneeCandidateList =
  (deps: InquiryDependencies) => async (input: { actor: AuthenticatedActor; tenantId: string; inquiryId: string }) => {
    const inquiry = await deps.inquiryRepository.find({
      tenantId: input.tenantId,
      inquiryId: input.inquiryId,
      organizationIds: await inquiryOrganizationIds(deps, input.actor),
    });
    return inquiry === null
      ? null
      : (await inquiryCandidates(deps, input.tenantId, inquiry.organizationId)).map((user) => ({
          userId: user.userId,
          displayName: user.displayName,
        }));
  };
