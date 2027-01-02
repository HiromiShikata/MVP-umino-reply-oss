export interface PhoneEnv {
  readonly DB: D1Database;
  readonly RECORDINGS: R2Bucket;
  readonly INQUIRY_CALL_SESSION: DurableObjectNamespace;
  readonly TWILIO_AUTH_TOKEN: string;
  readonly PUBLIC_BASE_URL: string;
  readonly OPENAI_API_KEY: string;
  readonly OPENAI_BASE_URL?: string;
  readonly OPENAI_REALTIME_MODEL?: string;
  readonly PHONE_RECEPTION_STATE?: string;
  readonly NOTIFICATION_WEBHOOK_KEY?: string;
  readonly NOTIFICATION_FETCH?: typeof fetch;
}

export const DEFAULT_OPENAI_BASE_URL = 'https://api.openai.com';
export const DEFAULT_REALTIME_MODEL = 'gpt-realtime-2.1';
