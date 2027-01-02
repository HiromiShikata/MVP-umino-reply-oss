import { PERMISSIONS } from '../../entity/permission/Permission';
import type { Tenant } from '../../entity/tenant/Tenant';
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

export const tenantCreate =
  (deps: {
    tenantRepository: TenantRepository;
    roleRepository: RoleRepository;
    invitationRepository: InvitationRepository;
    userRepository: UserRepository;
    mail: MailPort | null;
    publicBaseUrl: string;
    productName?: string;
    auditLogRepository: AuditLogRepository;
    runtime: RuntimePort;
  }) =>
  async (input: { actorUserId: string; name: string; ownerEmail: string }): Promise<Result<Tenant>> => {
    const name = input.name.trim();
    if (name.length < 1 || name.length > 60)
      return failure({ code: 'invalid_input', message: 'テナント名は1〜60文字です。' });
    const ownerEmail = input.ownerEmail.trim().toLowerCase();
    if (await deps.userRepository.findByEmail(ownerEmail))
      return failure({ code: 'conflict', message: 'このメールアドレスの利用者は既に登録されています。' });
    const tenant: Tenant = { id: deps.runtime.newId(), name, status: 'active', createdAt: deps.runtime.nowIso() };
    const role = { id: deps.runtime.newId(), tenantId: tenant.id, kind: 'owner' as const, name: 'Owner' };
    const invitation = await invitationDeliver({
      mail: deps.mail,
      runtime: deps.runtime,
      publicBaseUrl: deps.publicBaseUrl,
      productName: deps.productName,
    })({ tenantId: tenant.id, email: ownerEmail, roleId: role.id, createdAt: tenant.createdAt });
    if (!invitation.ok)
      return failure({
        code: 'mail_failed',
        message: '招待メールを送れなかったため、テナントは作成されていません。もう一度お試しください。',
      });
    await deps.tenantRepository.insert(tenant);
    await deps.roleRepository.insert(role, PERMISSIONS);
    await deps.invitationRepository.insert(invitation.value);
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId: tenant.id,
      actorUserId: input.actorUserId,
      action: 'tenant.create',
      targetType: 'tenant',
      targetId: tenant.id,
      result: 'success',
    });
    return success(tenant);
  };
