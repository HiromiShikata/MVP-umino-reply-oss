import { openAIResponsesAnswerEngine } from './adapter/answer/OpenAIResponsesAnswerEngine';
import { reportingAnswerEngine } from './adapter/answer/reportingAnswerEngine';
import { webCryptoPasswordHasher } from './adapter/crypto/WebCryptoPasswordHasher';
import { webCryptoRuntime } from './adapter/crypto/WebCryptoRuntime';
import type { PhoneEnv } from './adapter/endpoint/phone/PhoneEnv';
import { handlePhoneRoute } from './adapter/endpoint/phone/phoneRoutes';
import { createApp } from './adapter/endpoint/rest/createApp';
import { createGoogleIdTokenVerifier } from './adapter/google/GoogleIdTokenVerifier';
import type { EmailSendBinding } from './adapter/mail/CloudflareEmailMailPort';
import { mailDelivery } from './adapter/mail/mailDelivery';
import {
  enqueueOperatorErrorMail,
  errorNameOf,
  flushOperatorErrorDigest,
  recordRepeatedOperatorError,
} from './adapter/mail/OperatorErrorMail';
import { deliverDueNotifications } from './adapter/notification/deliverDueNotifications';
import { d1RetentionRepository } from './adapter/repository/d1/D1RetentionRepository';
import { d1SqlClient } from './adapter/repository/d1/D1SqlClient';
import { d1WebWidgetRepository } from './adapter/repository/d1/D1WebWidgetRepository';
import { r2RecordingFileStore } from './adapter/repository/r2/R2RecordingFileStore';
import { inquiryServiceStateOf } from './domain/entity/service-release/InquiryServiceState';
import { phoneReceptionStateOf } from './domain/entity/service-release/PhoneReceptionState';
import { DEFAULT_VISITOR_REQUESTS_PER_MINUTE } from './domain/policy/VisitorRequestRate';
import { tenantRetentionPurge } from './domain/usecase/tenant/TenantRetentionPurge';

export { InquiryCallSessionDurableObject as InquiryCallSession } from './adapter/endpoint/phone/InquiryCallSessionDurableObject';

export interface Env extends PhoneEnv {
  readonly ASSETS: Fetcher;
  readonly ANSWER_MODEL?: string;
  readonly VISITOR_REQUESTS_PER_MINUTE?: string;
  readonly GOOGLE_CLIENT_ID?: string;
  readonly EMAIL?: EmailSendBinding;
  readonly MAIL_FROM?: string;
  readonly INQUIRY_SERVICE_STATE?: string;
  readonly PHONE_RECEPTION_STATE?: string;
  readonly OPERATOR_ERROR_MAIL_TO?: string;
  readonly NOTIFICATION_WEBHOOK_KEY?: string;
}

const MAIL_DELIVERY_CRON = '* * * * *';
const AI_ANSWER_FAILED_KIND = 'AI answer failed';

const reportOperatorError = async (env: Env, kind: string, error: unknown): Promise<void> => {
  console.error(kind, errorNameOf(error));
  try {
    await enqueueOperatorErrorMail({
      to: env.OPERATOR_ERROR_MAIL_TO,
      sql: d1SqlClient(env.DB),
      runtime: webCryptoRuntime(),
      kind,
      error,
    });
  } catch (reportError) {
    console.error('operator error mail was not queued', errorNameOf(reportError));
  }
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      return await handleFetch(request, env);
    } catch (error) {
      await reportOperatorError(env, 'unexpected exception', error);
      throw error;
    }
  },
  async scheduled(controller: ScheduledController, env: Env, ctx?: ExecutionContext): Promise<void> {
    if (inquiryServiceStateOf(env.INQUIRY_SERVICE_STATE ?? null) !== 'released') return;
    try {
      await runScheduled(controller, env, ctx);
    } catch (error) {
      if (controller.cron === MAIL_DELIVERY_CRON) {
        console.error('mail delivery failed', errorNameOf(error));
        try {
          await recordRepeatedOperatorError({
            sql: d1SqlClient(env.DB),
            runtime: webCryptoRuntime(),
            kind: 'mail delivery failed',
            error,
          });
        } catch (reportError) {
          console.error('mail delivery failure was not counted', errorNameOf(reportError));
        }
      } else {
        await reportOperatorError(env, 'scheduled task failed', error);
      }
      throw error;
    }
  },
};

const handleFetch = async (request: Request, env: Env): Promise<Response> => {
  const inquiryServiceState = inquiryServiceStateOf(env.INQUIRY_SERVICE_STATE ?? null);
  if (inquiryServiceState === 'released') {
    if (!env.PUBLIC_BASE_URL) throw new Error('PUBLIC_BASE_URL is required');
    const phone = await handlePhoneRoute(request, env);
    if (phone !== null) return phone;
  }
  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/')) {
    if (
      inquiryServiceState === 'released' &&
      !env.EMAIL &&
      url.hostname !== 'localhost' &&
      url.hostname !== '127.0.0.1'
    ) {
      throw new Error('EMAIL binding is required for public hosts');
    }
    const sql = d1SqlClient(env.DB);
    const runtime = webCryptoRuntime();
    const delivery =
      inquiryServiceState === 'released'
        ? mailDelivery({
            email: env.EMAIL,
            from: env.MAIL_FROM,
            publicBaseUrl: env.PUBLIC_BASE_URL,
            sql,
            runtime,
            operatorErrorTo: env.OPERATOR_ERROR_MAIL_TO,
          })
        : undefined;
    const app = createApp({
      sql,
      runtime,
      passwordHasher: webCryptoPasswordHasher(),
      secureCookies: true,
      answerEngine: reportingAnswerEngine({
        engine: openAIResponsesAnswerEngine({
          baseUrl: env.OPENAI_BASE_URL ?? 'https://api.openai.com',
          apiKey: env.OPENAI_API_KEY ?? '',
          model: env.ANSWER_MODEL ?? 'gpt-6-luna',
        }),
        report: async (error) => {
          try {
            await recordRepeatedOperatorError({ sql, runtime, kind: AI_ANSWER_FAILED_KIND, error });
          } catch (reportError) {
            console.error('AI answer failure was not counted', errorNameOf(reportError));
          }
        },
      }),
      visitorRequestsPerMinute: parsePerMinute(env.VISITOR_REQUESTS_PER_MINUTE),
      googleClientId: env.GOOGLE_CLIENT_ID,
      googleIdTokenVerifier: env.GOOGLE_CLIENT_ID
        ? createGoogleIdTokenVerifier({
            clientId: env.GOOGLE_CLIENT_ID,
            issuers: ['https://accounts.google.com', 'accounts.google.com'],
            fetchJwks: async () => {
              const response = await fetch('https://www.googleapis.com/oauth2/v3/certs');
              const body = (await response.json()) as { keys: JsonWebKey[] };
              return body.keys;
            },
            nowSeconds: () => Math.floor(Date.now() / 1000),
          })
        : undefined,
      mail: delivery?.mail,
      publicBaseUrl: env.PUBLIC_BASE_URL,
      recordings: r2RecordingFileStore(env.RECORDINGS),
      inquiryServiceState,
      phoneReceptionState: phoneReceptionStateOf(env.PHONE_RECEPTION_STATE ?? null),
      reportUnexpectedError: async (error) => reportOperatorError(env, 'unexpected exception', error),
      notificationWebhookKey: env.NOTIFICATION_WEBHOOK_KEY,
      notificationFetch: fetch,
    });
    return app.fetch(request, env);
  }
  if (url.pathname.startsWith('/w/')) {
    return inquiryServiceState === 'released' ? widgetPage(request, env, url) : env.ASSETS.fetch(request);
  }
  return env.ASSETS.fetch(request);
};

const runScheduled = async (controller: ScheduledController, env: Env, ctx?: ExecutionContext): Promise<void> => {
  if (controller.cron === MAIL_DELIVERY_CRON) {
    if (!env.PUBLIC_BASE_URL) throw new Error('PUBLIC_BASE_URL is required');
    await flushOperatorErrorDigest({
      to: env.OPERATOR_ERROR_MAIL_TO,
      sql: d1SqlClient(env.DB),
      runtime: webCryptoRuntime(),
    });
    if (phoneReceptionStateOf(env.PHONE_RECEPTION_STATE ?? null) === 'released') {
      try {
        await deliverDueNotifications({
          sql: d1SqlClient(env.DB),
          runtime: webCryptoRuntime(),
          mail: mailDelivery({
            email: env.EMAIL,
            from: env.MAIL_FROM,
            publicBaseUrl: env.PUBLIC_BASE_URL,
            sql: d1SqlClient(env.DB),
            runtime: webCryptoRuntime(),
            operatorErrorTo: env.OPERATOR_ERROR_MAIL_TO,
          }).mail,
          fetch,
          webhookKey: env.NOTIFICATION_WEBHOOK_KEY,
          publicBaseUrl: env.PUBLIC_BASE_URL,
        });
      } catch (error) {
        await reportOperatorError(env, 'notification delivery failed', error);
      }
    }
    await mailDelivery({
      email: env.EMAIL,
      from: env.MAIL_FROM,
      publicBaseUrl: env.PUBLIC_BASE_URL,
      sql: d1SqlClient(env.DB),
      runtime: webCryptoRuntime(),
      operatorErrorTo: env.OPERATOR_ERROR_MAIL_TO,
    }).deliverQueued();
    return;
  }
  const purge = tenantRetentionPurge({
    retentionRepository: d1RetentionRepository(d1SqlClient(env.DB)),
    recordingFileStore: r2RecordingFileStore(env.RECORDINGS),
  });
  const purging = purge(webCryptoRuntime().nowIso()).then((result) => console.log('retention purge', result));
  ctx?.waitUntil?.(purging);
  await purging;
};

const widgetPage = async (request: Request, env: Env, url: URL): Promise<Response> => {
  const siteCode = url.pathname.split('/')[2] ?? '';
  const widget = await d1WebWidgetRepository(d1SqlClient(env.DB)).findBySiteCode(siteCode);
  const asset = await env.ASSETS.fetch(new Request(new URL('/', url), request));
  const headers = new Headers(asset.headers);
  headers.set('Content-Security-Policy', `frame-ancestors ${widget?.allowedOrigins.join(' ') || "'none'"}`);
  headers.set('Cache-Control', 'no-store');
  return new Response(asset.body, { status: asset.status, headers });
};

const parsePerMinute = (value: string | undefined): number => {
  const parsed = Number(value);
  return value !== undefined && Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_VISITOR_REQUESTS_PER_MINUTE;
};
