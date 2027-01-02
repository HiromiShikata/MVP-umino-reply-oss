import type { Context } from 'hono';
import type { z } from 'zod';
import type { InquiryServiceState } from '../../../domain/entity/service-release/InquiryServiceState';
import type { PhoneReceptionState } from '../../../domain/entity/service-release/PhoneReceptionState';
import type { AnswerEnginePort } from '../../../domain/usecase/adapter-interface/AnswerEnginePort';
import type { GoogleIdTokenVerifier } from '../../../domain/usecase/adapter-interface/GoogleIdTokenVerifier';
import type { InquiryHandoffNotifier } from '../../../domain/usecase/adapter-interface/InquiryHandoffNotifier';
import type { MailPort } from '../../../domain/usecase/adapter-interface/MailPort';
import type { PasswordHasherPort } from '../../../domain/usecase/adapter-interface/PasswordHasherPort';
import type { RecordingFileStore } from '../../../domain/usecase/adapter-interface/RecordingFileStore';
import type { RuntimePort } from '../../../domain/usecase/adapter-interface/RuntimePort';
import type { SqlClient } from '../../repository/SqlClient';
import type { AppBindings } from './AppContext';
import { apiError } from './errorResponse';

export interface HandlerDependencies {
  readonly inquiryServiceState: InquiryServiceState;
  readonly phoneReceptionState?: PhoneReceptionState;
  readonly sql: SqlClient;
  readonly runtime: RuntimePort;
  readonly passwordHasher: PasswordHasherPort;
  readonly secureCookies: boolean;
  readonly publicBaseUrl: string;
  readonly answerEngine?: AnswerEnginePort;
  readonly inquiryHandoffNotifier?: InquiryHandoffNotifier;
  readonly visitorRequestsPerMinute?: number;
  readonly googleIdTokenVerifier?: GoogleIdTokenVerifier;
  readonly googleClientId?: string;
  readonly mail?: MailPort;
  readonly invitationCreatedAt?: string;
  readonly recordings: RecordingFileStore;
  readonly reportUnexpectedError?: (error: unknown) => Promise<void>;
  readonly notificationWebhookKey?: string;
  readonly notificationFetch?: typeof fetch;
}

export type Handler = (c: Context<AppBindings>) => Promise<Response>;

export type HandlerMap = Readonly<Record<string, Handler>>;

export const parseJson = async <T>(
  c: Context<AppBindings>,
  schema: z.ZodType<T>,
): Promise<{ ok: true; value: T } | { ok: false; response: Response }> => {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    return { ok: false, response: apiError(c, 'invalid_input') };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, response: apiError(c, 'invalid_input', '入力を確かめてください。') };
  }
  return { ok: true, value: parsed.data };
};
