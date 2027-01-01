import type { MailPort } from '../adapter-interface/MailPort';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { InvitationRepository } from '../adapter-interface/repository/InvitationRepository';
import type { RoleRepository } from '../adapter-interface/repository/RoleRepository';
import type { TenantRepository } from '../adapter-interface/repository/TenantRepository';
import type { UserRepository } from '../adapter-interface/repository/UserRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { invitationDeliver } from '../invitation/InvitationDeliver';
import { failure, type Result, success } from '../Result';
import { tenantOwnerInvitationState } from './TenantOwnerInvitationState';

export interface TenantOwnerInvitation {
  readonly email: string;
  readonly expiresAt: string;
}

export const tenantOwnerInvitationResend =
  (deps: {
    readonly tenantRepository: TenantRepository;
    readonly invitationRepository: InvitationRepository;
    readonly roleRepository: RoleRepository;
    readonly userRepository: UserRepository;
    readonly auditLogRepository: AuditLogRepository;
    readonly mail: MailPort | null;
    readonly publicBaseUrl: string;
    readonly productName?: string;
    readonly runtime: RuntimePort;
  }) =>
  async (
    actorUserId: string,
    tenantId: string,
  ): Promise<Result<{ readonly invitation: TenantOwnerInvitation | null }>> => {
    const tenant = await deps.tenantRepository.findById(tenantId);
    if (!tenant) return failure({ code: 'not_found' });
    const ownerRole = (await deps.roleRepository.listByTenant(tenantId)).find((role) => role.kind === 'owner');
    if (!ownerRole) return failure({ code: 'not_found' });
    const ownerInvitations = (await deps.invitationRepository.listByTenant(tenantId)).filter(
      (invitation) => invitation.roleId === ownerRole.id,
    );
    const users = await deps.userRepository.listByTenant(tenantId);
    const invitationState = tenantOwnerInvitationState({
      invitations: ownerInvitations,
      users,
      nowIso: deps.runtime.nowIso(),
    });
    if (!invitationState.expiredInvitation && invitationState.ownerJoined) return success({ invitation: null });
    if (invitationState.validInvitation) {
      return success({
        invitation: {
          email: invitationState.validInvitation.email,
          expiresAt: invitationState.validInvitation.expiresAt,
        },
      });
    }
    if (!invitationState.expiredInvitation) return failure({ code: 'not_found' });
    if (await deps.userRepository.findByEmail(invitationState.expiredInvitation.email)) {
      return failure({ code: 'conflict', message: 'このメールアドレスの利用者は既に登録されています。' });
    }
    const delivered = await invitationDeliver({
      mail: deps.mail,
      runtime: deps.runtime,
      publicBaseUrl: deps.publicBaseUrl,
      productName: deps.productName,
    })({
      tenantId,
      email: invitationState.expiredInvitation.email,
      roleId: ownerRole.id,
      createdAt: deps.runtime.nowIso(),
    });
    if (!delivered.ok) return failure({ code: 'mail_failed' });
    await deps.invitationRepository.insert(delivered.value);
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId,
      actorUserId,
      action: 'tenant.ownerInvitation.resend',
      targetType: 'tenant',
      targetId: tenantId,
      result: 'success',
    });
    return success({
      invitation: {
        email: delivered.value.email,
        expiresAt: delivered.value.expiresAt,
      },
    });
  };
