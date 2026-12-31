import type { Tenant } from '../../entity/tenant/Tenant';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { InvitationRepository } from '../adapter-interface/repository/InvitationRepository';
import type { RoleRepository } from '../adapter-interface/repository/RoleRepository';
import type { TenantRepository, TenantUsageCounts } from '../adapter-interface/repository/TenantRepository';
import type { UserRepository } from '../adapter-interface/repository/UserRepository';
import { failure, type Result, success } from '../Result';
import { tenantOwnerInvitationState } from './TenantOwnerInvitationState';
export const tenantRead =
  (deps: {
    tenantRepository: TenantRepository;
    invitationRepository: InvitationRepository;
    roleRepository: RoleRepository;
    userRepository: UserRepository;
    runtime: RuntimePort;
  }) =>
  async (
    tenantId: string,
  ): Promise<
    Result<{
      tenant: Tenant;
      usage: TenantUsageCounts;
      expiredOwnerInvitation: { readonly email: string; readonly expiresAt: string } | null;
    }>
  > => {
    const tenant = await deps.tenantRepository.findById(tenantId);
    if (tenant === null) return failure({ code: 'not_found' });
    const ownerRole = (await deps.roleRepository.listByTenant(tenant.id)).find((role) => role.kind === 'owner');
    const users = await deps.userRepository.listByTenant(tenant.id);
    const invitations = ownerRole
      ? (await deps.invitationRepository.listByTenant(tenant.id)).filter(
          (invitation) => invitation.roleId === ownerRole.id,
        )
      : [];
    const invitationState = tenantOwnerInvitationState({
      invitations,
      users,
      nowIso: deps.runtime.nowIso(),
    });
    return success({
      tenant,
      usage: await deps.tenantRepository.usageCounts(tenant.id),
      expiredOwnerInvitation:
        invitationState.ownerJoined || invitationState.validInvitation || !invitationState.expiredInvitation
          ? null
          : {
              email: invitationState.expiredInvitation.email,
              expiresAt: invitationState.expiredInvitation.expiresAt,
            },
    });
  };
