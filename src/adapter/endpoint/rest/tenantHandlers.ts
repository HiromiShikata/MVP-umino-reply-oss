import type {
  TenantCreateRequest,
  TenantDetailResponse,
  TenantListResponse,
  TenantOwnerInvitationResendResponse,
  TenantPhoneNumberCreateResponse,
  TenantPhoneNumberDeleteResponse,
  TenantStatusChangeRequest,
  TenantStatusChangeResponse,
  TenantSummary,
} from '../../../contract/v1/dto';
import { tenantCreateSchema, tenantPhoneNumberSchema, tenantStatusChangeSchema } from '../../../contract/v1/schemas';
import type { Tenant } from '../../../domain/entity/tenant/Tenant';
import { tenantCreate } from '../../../domain/usecase/tenant/TenantCreate';
import { tenantList } from '../../../domain/usecase/tenant/TenantList';
import { tenantOwnerInvitationResend } from '../../../domain/usecase/tenant/TenantOwnerInvitationResend';
import { tenantRead } from '../../../domain/usecase/tenant/TenantRead';
import { tenantStatusChange } from '../../../domain/usecase/tenant/TenantStatusChange';
import { phoneLineCreate } from '../../../domain/usecase/tenant-settings/PhoneLineCreate';
import { phoneLineDelete } from '../../../domain/usecase/tenant-settings/PhoneLineDelete';
import { tenantSettingsRead } from '../../../domain/usecase/tenant-settings/TenantSettingsRead';
import { d1AuditLogRepository } from '../../repository/d1/D1AuditLogRepository';
import { d1InvitationRepository } from '../../repository/d1/D1InvitationRepository';
import { d1PhoneLineRepository } from '../../repository/d1/D1PhoneLineRepository';
import { d1RoleRepository } from '../../repository/d1/D1RoleRepository';
import { d1TenantRepository } from '../../repository/d1/D1TenantRepository';
import { d1TenantSettingsRepository } from '../../repository/d1/D1TenantSettingsRepository';
import { d1UserRepository } from '../../repository/d1/D1UserRepository';
import { apiError, respondUseCaseError } from './errorResponse';
import { type HandlerDependencies, type HandlerMap, parseJson } from './handlerSupport';

const toTenantSummary = (tenant: Tenant): TenantSummary => ({
  id: tenant.id,
  name: tenant.name,
  status: tenant.status,
  createdAt: tenant.createdAt,
});

export const tenantHandlers = ({ sql, runtime, mail, publicBaseUrl, productName }: HandlerDependencies): HandlerMap => {
  const tenantRepository = d1TenantRepository(sql);
  const roleRepository = d1RoleRepository(sql);
  const auditLogRepository = d1AuditLogRepository(sql);
  const invitationRepository = d1InvitationRepository(sql);
  const userRepository = d1UserRepository(sql);
  const phoneLineRepository = d1PhoneLineRepository(sql);

  return {
    'admin.tenant.list': async (c) => {
      const tenants = await tenantList({ tenantRepository })();
      const usageCounts = await tenantRepository.listUsageCounts();
      const response: TenantListResponse = {
        tenants: tenants.map((tenant) => ({
          ...toTenantSummary(tenant),
          usage: usageCounts.get(tenant.id) ?? { users: 0, inquiries: 0, calls: 0 },
        })),
      };
      return c.json(response, 200);
    },
    'admin.tenant.read': async (c) => {
      const result = await tenantRead({
        tenantRepository,
        invitationRepository,
        roleRepository,
        userRepository,
        runtime,
      })(c.req.param('tenantId') ?? '');
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      const settings = await tenantSettingsRead({
        tenantSettingsRepository: d1TenantSettingsRepository(sql),
        runtime,
      })(result.value.tenant.id);
      if (!settings.ok) {
        return respondUseCaseError(c, settings.error);
      }
      const response: TenantDetailResponse = {
        tenant: toTenantSummary(result.value.tenant),
        usage: { ...result.value.usage, callDurationSeconds: result.value.usage.callDurationSeconds ?? 0 },
        aiUsage: {
          monthYen: settings.value.aiMonthlyUsageYen,
          capYen: settings.value.settings.aiMonthlyLimitYen,
        },
        expiredOwnerInvitation: result.value.expiredOwnerInvitation,
        phoneNumbers: (await phoneLineRepository.listByTenant(result.value.tenant.id)).flatMap((line) =>
          line.phoneNumber ? [{ id: line.id, phoneNumber: line.phoneNumber }] : [],
        ),
      };
      return c.json(response, 200);
    },
    'admin.tenant.phoneNumber.create': async (c) => {
      const session = c.get('session');
      if (session === null) return apiError(c, 'unauthenticated');
      const body = await parseJson(c, tenantPhoneNumberSchema);
      if (!body.ok) return body.response;
      const result = await phoneLineCreate({ phoneLineRepository, auditLogRepository, runtime })(
        session.actor,
        c.req.param('tenantId') ?? '',
        body.value.phoneNumber,
      );
      if (!result.ok) return respondUseCaseError(c, result.error);
      return c.json(
        {
          phoneNumber: { id: result.value.id, phoneNumber: body.value.phoneNumber },
        } satisfies TenantPhoneNumberCreateResponse,
        200,
      );
    },
    'admin.tenant.phoneNumber.delete': async (c) => {
      const session = c.get('session');
      if (session === null) return apiError(c, 'unauthenticated');
      const result = await phoneLineDelete({ phoneLineRepository, auditLogRepository, runtime })(
        session.actor,
        c.req.param('tenantId') ?? '',
        c.req.param('phoneLineId') ?? '',
      );
      if (!result.ok) return respondUseCaseError(c, result.error);
      return c.json({ phoneNumber: result.value } satisfies TenantPhoneNumberDeleteResponse, 200);
    },
    'admin.tenant.ownerInvitation.resend': async (c) => {
      const session = c.get('session');
      if (session === null) return apiError(c, 'unauthenticated');
      const result = await tenantOwnerInvitationResend({
        tenantRepository,
        invitationRepository,
        roleRepository,
        userRepository,
        auditLogRepository,
        mail: mail ?? null,
        publicBaseUrl,
        productName,
        runtime,
      })(session.user.id, c.req.param('tenantId') ?? '');
      if (!result.ok) return respondUseCaseError(c, result.error);
      const response: TenantOwnerInvitationResendResponse = { invitation: result.value.invitation };
      return c.json(response, 200);
    },
    'admin.tenant.create': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const body = await parseJson(c, tenantCreateSchema);
      if (!body.ok) {
        return body.response;
      }
      const input: TenantCreateRequest = body.value;
      const result = await tenantCreate({
        tenantRepository,
        roleRepository,
        invitationRepository,
        userRepository,
        mail: mail ?? null,
        publicBaseUrl,
        productName,
        auditLogRepository,
        runtime,
      })({ actorUserId: session.user.id, name: input.name, ownerEmail: input.ownerEmail });
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      return c.json(toTenantSummary(result.value), 201);
    },
    'admin.tenant.status.change': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const body = await parseJson(c, tenantStatusChangeSchema);
      if (!body.ok) {
        return body.response;
      }
      const input: TenantStatusChangeRequest = body.value;
      const result = await tenantStatusChange({ tenantRepository, auditLogRepository, runtime })(
        session.user.id,
        c.req.param('tenantId') ?? '',
        input.status,
      );
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      const response: TenantStatusChangeResponse = { tenant: toTenantSummary(result.value) };
      return c.json(response, 200);
    },
  };
};
