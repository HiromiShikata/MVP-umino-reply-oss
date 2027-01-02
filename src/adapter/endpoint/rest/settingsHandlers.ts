import type {
  BotSettingsDto,
  PhoneSettingsDto,
  TenantSettingsDto,
  TenantSettingsUpdateRequest,
  WebSettingsDto,
} from '../../../contract/v1/dto';
import {
  botSettingsSchema,
  phoneSettingsSchema,
  tenantSettingsUpdateSchema,
  webSettingsSchema,
} from '../../../contract/v1/schemas';
import type { BotProfile } from '../../../domain/entity/bot-profile/BotProfile';
import type { PhoneLine } from '../../../domain/entity/phone-line/PhoneLine';
import type { PhoneReceptionState } from '../../../domain/entity/service-release/PhoneReceptionState';
import type { WebWidget } from '../../../domain/entity/web-widget/WebWidget';
import { botProfileRead } from '../../../domain/usecase/tenant-settings/BotProfileRead';
import { botProfileUpdate } from '../../../domain/usecase/tenant-settings/BotProfileUpdate';
import { phoneLineRead } from '../../../domain/usecase/tenant-settings/PhoneLineRead';
import { phoneLineUpdate } from '../../../domain/usecase/tenant-settings/PhoneLineUpdate';
import {
  type TenantSettingsView,
  tenantSettingsRead,
} from '../../../domain/usecase/tenant-settings/TenantSettingsRead';
import { tenantSettingsUpdate } from '../../../domain/usecase/tenant-settings/TenantSettingsUpdate';
import { webWidgetRead } from '../../../domain/usecase/tenant-settings/WebWidgetRead';
import { webWidgetUpdate } from '../../../domain/usecase/tenant-settings/WebWidgetUpdate';
import { d1AuditLogRepository } from '../../repository/d1/D1AuditLogRepository';
import { d1BotProfileRepository } from '../../repository/d1/D1BotProfileRepository';
import { d1OrganizationRepository } from '../../repository/d1/D1OrganizationRepository';
import { d1PhoneLineRepository } from '../../repository/d1/D1PhoneLineRepository';
import { d1TenantRepository } from '../../repository/d1/D1TenantRepository';
import { d1TenantSettingsRepository } from '../../repository/d1/D1TenantSettingsRepository';
import { d1WebWidgetRepository } from '../../repository/d1/D1WebWidgetRepository';
import { apiError, respondUseCaseError } from './errorResponse';
import { type HandlerDependencies, type HandlerMap, parseJson } from './handlerSupport';

interface BusinessHours {
  readonly start: string;
  readonly end: string;
}

const parseBusinessHours = (json: string): BusinessHours => {
  const parsed = JSON.parse(json) as BusinessHours;
  return { start: parsed.start, end: parsed.end };
};

const toTenantDto = (view: TenantSettingsView): TenantSettingsDto => ({
  companyName: view.settings.companyName,
  contactEmail: view.settings.contactEmail,
  recordingRetentionDays: view.settings.recordingRetentionDays,
  transcriptRetentionDays: view.settings.transcriptRetentionDays,
  aiMonthlyUsageYen: view.aiMonthlyUsageYen,
  aiMonthlyLimitYen: view.settings.aiMonthlyLimitYen,
});

const toBotDto = (profile: BotProfile): BotSettingsDto => ({
  botName: profile.botName,
  companyName: profile.companyName,
  iconDataUrl: profile.iconDataUrl,
  accentColor: profile.accentColor,
  firstGreeting: profile.firstGreeting,
});

const toWebDto = (widget: WebWidget): WebSettingsDto => ({
  siteCode: widget.siteCode,
  allowedOrigins: widget.allowedOrigins,
  acceptingState: widget.acceptingState,
  organizationId: widget.organizationId,
});

const toPhoneDto = (
  line: PhoneLine & { readonly phoneNumbers: readonly string[] },
  receptionFeatureState: PhoneReceptionState,
): PhoneSettingsDto => {
  const hours = parseBusinessHours(line.businessHoursJson);
  return {
    phoneNumbers: line.phoneNumbers,
    receptionStartTime: hours.start,
    receptionEndTime: hours.end,
    greetingText: line.greetingText,
    outOfHoursGuidance: line.outOfHoursGuidance,
    handoffDestination: line.handoffDestination,
    organizationId: line.organizationId,
    receptionMode: line.receptionMode,
    recordingMode: line.recordingMode,
    receptionFeatureState,
  };
};

export const settingsHandlers = ({ sql, runtime, phoneReceptionState }: HandlerDependencies): HandlerMap => {
  const tenantSettingsRepository = d1TenantSettingsRepository(sql);
  const botProfileRepository = d1BotProfileRepository(sql);
  const webWidgetRepository = d1WebWidgetRepository(sql);
  const phoneLineRepository = d1PhoneLineRepository(sql);
  const auditLogRepository = d1AuditLogRepository(sql);
  const tenantRepository = d1TenantRepository(sql);
  const organizationRepository = d1OrganizationRepository(sql);

  return {
    'settings.tenant.read': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const result = await tenantSettingsRead({ tenantSettingsRepository, runtime })(c.req.param('tenantId') ?? '');
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      return c.json(toTenantDto(result.value), 200);
    },
    'settings.tenant.update': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const body = await parseJson(c, tenantSettingsUpdateSchema);
      if (!body.ok) {
        return body.response;
      }
      const input: TenantSettingsUpdateRequest = body.value;
      const result = await tenantSettingsUpdate({ tenantSettingsRepository, auditLogRepository, runtime })(
        session.actor,
        c.req.param('tenantId') ?? '',
        input,
      );
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      return c.json(toTenantDto(result.value), 200);
    },
    'settings.bot.read': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const result = await botProfileRead({ botProfileRepository, tenantRepository })(c.req.param('tenantId') ?? '');
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      return c.json(toBotDto(result.value), 200);
    },
    'settings.bot.update': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const body = await parseJson(c, botSettingsSchema);
      if (!body.ok) {
        return body.response;
      }
      const result = await botProfileUpdate({ botProfileRepository, tenantRepository, auditLogRepository, runtime })(
        session.actor,
        c.req.param('tenantId') ?? '',
        body.value,
      );
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      return c.json(toBotDto(result.value), 200);
    },
    'settings.web.read': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const result = await webWidgetRead({ webWidgetRepository, tenantRepository })(c.req.param('tenantId') ?? '');
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      return c.json(toWebDto(result.value), 200);
    },
    'settings.web.update': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const body = await parseJson(c, webSettingsSchema);
      if (!body.ok) {
        return body.response;
      }
      const result = await webWidgetUpdate({
        webWidgetRepository,
        tenantRepository,
        organizationRepository,
        auditLogRepository,
        runtime,
      })(session.actor, c.req.param('tenantId') ?? '', {
        allowedOrigins: body.value.allowedOrigins,
        acceptingState: body.value.acceptingState,
        organizationId: body.value.organizationId,
      });
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      return c.json(toWebDto(result.value), 200);
    },
    'settings.phone.read': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const result = await phoneLineRead({ phoneLineRepository, tenantRepository })(c.req.param('tenantId') ?? '');
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      return c.json(toPhoneDto(result.value, phoneReceptionState ?? 'unreleased'), 200);
    },
    'settings.phone.update': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const body = await parseJson(c, phoneSettingsSchema);
      if (!body.ok) {
        return body.response;
      }
      const input = body.value;
      const result = await phoneLineUpdate({
        phoneLineRepository,
        tenantRepository,
        organizationRepository,
        auditLogRepository,
        runtime,
      })(session.actor, c.req.param('tenantId') ?? '', {
        businessHoursJson: JSON.stringify({ start: input.receptionStartTime, end: input.receptionEndTime }),
        outOfHoursGuidance: input.outOfHoursGuidance,
        handoffDestination: input.handoffDestination,
        greetingText: input.greetingText,
        organizationId: input.organizationId,
        receptionMode: input.receptionMode,
        recordingMode: input.recordingMode,
      });
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      return c.json(toPhoneDto(result.value, phoneReceptionState ?? 'unreleased'), 200);
    },
  };
};
