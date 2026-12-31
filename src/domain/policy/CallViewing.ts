import type { AuthenticatedActor } from './AuthenticatedActor';

export const canViewCallOrganization = (input: {
  readonly actor: AuthenticatedActor;
  readonly organizationId: string | null;
  readonly viewableOrganizationIds: readonly string[];
}): boolean => {
  if (input.actor.roleKind === 'owner') return true;
  if (input.organizationId === null) return false;
  return input.viewableOrganizationIds.includes(input.organizationId);
};
