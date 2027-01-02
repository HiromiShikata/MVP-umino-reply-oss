import { z } from 'zod';
import { PERMISSIONS } from '../../domain/entity/permission/Permission';
import { phoneReceptionModes, phoneRecordingModes } from '../../domain/entity/phone-line/PhoneLineModes';

export const sessionCreateSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(1024),
});
export const googleSignInSchema = z.object({ idToken: z.string().min(1).max(10000) });
export const invitationCreateSchema = z.object({ email: z.string().trim().max(254), roleId: z.string().min(1) });
export const invitationAcceptSchema = z.object({
  displayName: z.string().trim().min(1).max(120),
  password: z.string().min(1).max(1024),
});
export const userUpdateSchema = z.object({
  roleId: z.string().min(1),
  status: z.enum(['active', 'suspended']),
  organizationIds: z.array(z.string()),
  viewableOrganizationIds: z.array(z.string()),
});
export const directoryImportValidateSchema = z.object({ csvText: z.string().max(1000000) });

export const accountUpdateSchema = z.object({
  displayName: z.string().trim().min(1).max(60),
  email: z.string().trim().email().max(254),
});

export const accountPasswordChangeSchema = z.object({
  currentPassword: z.string().min(1).max(1024),
  newPassword: z.string().min(1).max(1024),
});

export const roleCreateSchema = z.object({
  name: z.string().trim().min(1).max(60),
  permissions: z.array(z.enum(PERMISSIONS)).min(1).max(PERMISSIONS.length),
});

export const directoryImportCsvSchema = z.object({
  csvText: z.string().min(1).max(1000000),
});

export const roleUpdateSchema = roleCreateSchema;

export const organizationWriteSchema = z.object({
  name: z.string().trim().min(1).max(60),
  parentOrganizationId: z.string().min(1).nullable(),
});

export const tenantCreateSchema = z.object({
  name: z.string().trim().min(1).max(60),
  ownerEmail: z.string().trim().email().max(254),
});

export const tenantStatusChangeSchema = z.object({
  status: z.enum(['active', 'suspended']),
});

export const auditLogQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
  from: z.iso.date().nullish(),
  to: z.iso.date().nullish(),
  actorUserId: z.string().trim().min(1).max(100).nullish(),
  action: z.string().trim().min(1).max(100).nullish(),
});

export const visitorInquiryCreateSchema = z.object({
  question: z.string().max(4000),
});

export const visitorMessageSchema = z.object({
  visitorToken: z.string().min(1).max(200),
  question: z.string().max(4000),
});

export const visitorHandoffSchema = z.object({
  visitorToken: z.string().min(1).max(200),
  contactName: z.string().max(200).nullable(),
  contact: z.string().max(320).nullable().optional(),
});

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

const TIME_OF_DAY = /^([01]\d|2[0-3]):[0-5]\d$/;

const RECORDING_RETENTION_DAYS = z.union([z.literal(30), z.literal(90), z.literal(180), z.literal(365)]);

const TRANSCRIPT_RETENTION_DAYS = z.union([z.literal(90), z.literal(180), z.literal(365), z.literal(730)]);
const HTTP_URL = z.url({ protocol: /^https?$/i });
const CONTACT_EMAIL = z
  .union([z.null(), z.literal(''), z.string().trim().email().max(254)])
  .transform((value) => (value === null || value === '' ? null : value));

export const knowledgeDocumentWriteSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(20000),
  organizationId: z.string().min(1).max(100).nullable(),
  sourceUrl: HTTP_URL.max(2000).nullable(),
  answerAudience: z
    .discriminatedUnion('kind', [
      z.object({ kind: z.literal('everyone') }),
      z.object({ kind: z.literal('caller_companies'), callerCompanyIds: z.array(z.string()) }),
      z.object({
        kind: z.literal('industries'),
        industryIds: z.array(z.string()),
        answersToClaimedIndustry: z.boolean(),
      }),
    ])
    .optional(),
});

export const industryWriteSchema = z.object({ name: z.string().trim().min(1).max(100) });
export const callerCompanyWriteSchema = z.object({
  name: z.string().trim().min(1).max(200),
  industryId: z.string().min(1).nullable(),
  phoneNumbers: z.array(z.string().trim().min(1).max(30)).min(1).max(20),
});

export const tenantSettingsUpdateSchema = z.object({
  companyName: z.string().trim().min(1).max(100),
  contactEmail: CONTACT_EMAIL.optional(),
  recordingRetentionDays: RECORDING_RETENTION_DAYS,
  transcriptRetentionDays: TRANSCRIPT_RETENTION_DAYS,
});

export const BOT_ICON_MAX_BYTES = 140 * 1024;

export const decodedDataUrlBytes = (dataUrl: string): number => {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return (base64.length * 3) / 4 - padding;
};

export const botSettingsSchema = z.object({
  botName: z.string().trim().min(1).max(40),
  companyName: z.string().trim().min(1).max(100),
  iconDataUrl: z
    .string()
    .max(200000)
    .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/)
    .refine((dataUrl) => decodedDataUrlBytes(dataUrl) <= BOT_ICON_MAX_BYTES, 'icon_too_large')
    .nullable(),
  accentColor: z.string().regex(HEX_COLOR),
  firstGreeting: z.string().trim().min(1).max(300),
});

export const webSettingsSchema = z.object({
  siteCode: z.string().max(100),
  allowedOrigins: z.array(HTTP_URL.max(200)).max(20),
  acceptingState: z.enum(['accepting', 'paused']),
  organizationId: z.string().max(100).nullable().optional(),
});

export const phoneSettingsSchema = z.object({
  phoneNumbers: z.array(z.string().max(30)),
  receptionStartTime: z.string().regex(TIME_OF_DAY),
  receptionEndTime: z.string().regex(TIME_OF_DAY),
  greetingText: z.string().max(500),
  outOfHoursGuidance: z.string().max(500),
  handoffDestination: z.string().trim().max(30).nullable(),
  organizationId: z.string().max(100).nullable().optional(),
  receptionMode: z.enum(phoneReceptionModes).optional(),
  recordingMode: z.enum(phoneRecordingModes).optional(),
});

export const inquiryMessageReplySchema = z.object({ body: z.string().trim().min(1).max(2000) });
export const inquiryHandoffUpdateSchema = z.object({ status: z.enum(['waiting', 'accepted', 'done']) });
export const inquiryAssigneeUpdateSchema = z.object({ assigneeUserId: z.string().nullable() });
export const errorReportSchema = z.object({ reason: z.string().max(500) });
export const inquiryListQuerySchema = z.object({
  status: z.enum(['todo', 'handoff', 'done', 'answered']).optional(),
  channel: z.enum(['web', 'phone']).optional(),
  assignee: z.string().optional(),
  q: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const tenantPhoneNumberSchema = z.object({ phoneNumber: z.string().regex(/^\+[1-9][0-9]{7,14}$/) });
