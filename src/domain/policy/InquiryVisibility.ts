import type { Organization } from '../entity/organization/Organization';
import type { Permission } from '../entity/permission/Permission';
import type { RoleKind } from '../entity/role/Role';
import type { AuthenticatedActor } from './AuthenticatedActor';
import { expandWithDescendants } from './ViewableOrganization';

export interface InquiryHandlingUser {
  readonly userId: string;
  readonly email: string;
  readonly displayName: string;
  readonly roleKind: RoleKind;
  readonly permissions: readonly Permission[];
  readonly viewableOrganizationIds: readonly string[];
}

export const inquiryHandlingUsers = (input: {
  readonly users: readonly InquiryHandlingUser[];
  readonly organizations: readonly Organization[];
  readonly inquiryOrganizationId: string | null;
}): InquiryHandlingUser[] => {
  return input.users.filter(
    (user) =>
      user.roleKind === 'owner' ||
      (input.inquiryOrganizationId !== null &&
        user.permissions.includes('InquiryHandling') &&
        expandWithDescendants(input.organizations, user.viewableOrganizationIds).includes(input.inquiryOrganizationId)),
  );
};

export const inquiryViewableOrganizationIds = (input: {
  readonly actor: Pick<AuthenticatedActor, 'roleKind'>;
  readonly organizations: readonly Organization[];
  readonly viewableOrganizationIds: readonly string[];
}): string[] | null => {
  if (input.actor.roleKind === 'owner') return null;
  return expandWithDescendants(input.organizations, input.viewableOrganizationIds);
};
