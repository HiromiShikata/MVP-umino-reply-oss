import { z } from 'zod';

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
const CLOCK_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

export const TenantDataSchema = z
  .object({
    tenant: z.object({ slug: z.string().regex(SLUG_PATTERN), name: z.string().min(1) }).strict(),
    botProfile: z
      .object({
        companyName: z.string().min(1),
        firstGreeting: z.string().min(1),
        accentColor: z.string().regex(HEX_COLOR_PATTERN),
      })
      .strict(),
    webWidget: z.object({ siteCode: z.string().regex(SLUG_PATTERN), allowedOrigin: z.url() }).strict(),
    phoneLine: z
      .object({
        businessHours: z
          .object({ start: z.string().regex(CLOCK_PATTERN), end: z.string().regex(CLOCK_PATTERN) })
          .strict(),
        outOfHoursGuidance: z.string(),
        greetingText: z.string().min(1),
        recordingConsentText: z.string().min(1),
        transcriptConsentText: z.string().min(1),
      })
      .strict(),
    knowledgeDocuments: z
      .array(z.object({ title: z.string().min(1), body: z.string().min(1), sourceUrl: z.url() }).strict())
      .min(1),
  })
  .strict();

export type TenantData = z.infer<typeof TenantDataSchema>;
