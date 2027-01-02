import type { BotProfile } from '../../entity/bot-profile/BotProfile';
import type { PhoneLine } from '../../entity/phone-line/PhoneLine';
import { currentPhoneReceptionMode, currentPhoneRecordingMode } from '../../entity/phone-line/PhoneLineModes';
import type { Tenant } from '../../entity/tenant/Tenant';
import type { WebWidget } from '../../entity/web-widget/WebWidget';

export const DEFAULT_BOT_ACCENT_COLOR = '#2F5E9E';
export const DEFAULT_PHONE_BUSINESS_HOURS_JSON = '{"start":"09:00","end":"22:00"}';

export const botProfileDefault = (tenant: Tenant): BotProfile => ({
  tenantId: tenant.id,
  botName: tenant.name,
  companyName: tenant.name,
  iconDataUrl: null,
  accentColor: DEFAULT_BOT_ACCENT_COLOR,
  firstGreeting: '',
});

export const webWidgetDefault = (tenantId: string): WebWidget => ({
  id: '',
  tenantId,
  organizationId: null,
  siteCode: '',
  allowedOrigins: [],
  acceptingState: 'paused',
});

export const phoneLineDefault = (tenantId: string): PhoneLine => ({
  id: '',
  tenantId,
  organizationId: null,
  phoneNumber: null,
  businessHoursJson: DEFAULT_PHONE_BUSINESS_HOURS_JSON,
  outOfHoursGuidance: '',
  handoffDestination: null,
  greetingText: '',
  receptionMode: currentPhoneReceptionMode,
  recordingMode: currentPhoneRecordingMode,
});
