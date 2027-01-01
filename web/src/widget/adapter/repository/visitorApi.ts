import type { ApiErrorBody } from '../../../../../src/contract/v1/dto';
import { readServerSentEvents, type ServerSentEvent } from './readServerSentEvents';

export type VisitorApiResult<T> =
  | { readonly ok: true; readonly status: number; readonly data: T }
  | { readonly ok: false; readonly status: number; readonly message: string };

const PARENT_ORIGIN_HEADER = 'x-parent-origin';
const VISITOR_TOKEN_HEADER = 'x-visitor-token';
const FALLBACK_MESSAGE = '通信に失敗しました。もう一度お試しください。';

const messageOf = (payload: unknown): string => {
  const message = (payload as ApiErrorBody | null)?.error?.message;
  return typeof message === 'string' ? message : FALLBACK_MESSAGE;
};

export const visitorFetchJson = async <T>(
  method: 'GET' | 'POST',
  path: string,
  parentOrigin: string,
  options: { readonly body?: unknown; readonly visitorToken?: string } = {},
): Promise<VisitorApiResult<T>> => {
  const headers: Record<string, string> = { [PARENT_ORIGIN_HEADER]: parentOrigin };
  if (options.visitorToken !== undefined) {
    headers[VISITOR_TOKEN_HEADER] = options.visitorToken;
  }
  if (options.body !== undefined) {
    headers['content-type'] = 'application/json';
  }
  const response = await fetch(`/api/v1${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  if (response.status === 204) {
    return { ok: true, status: response.status, data: undefined as T };
  }
  const payload: unknown = await response.json().catch(() => null);
  if (response.ok) {
    return { ok: true, status: response.status, data: payload as T };
  }
  return { ok: false, status: response.status, message: messageOf(payload) };
};

export const visitorStream = async (
  path: string,
  parentOrigin: string,
  body: unknown,
  onEvent: (event: ServerSentEvent) => void,
): Promise<void> => {
  const response = await fetch(`/api/v1${path}`, {
    method: 'POST',
    headers: {
      [PARENT_ORIGIN_HEADER]: parentOrigin,
      'content-type': 'application/json',
      accept: 'text/event-stream',
    },
    body: JSON.stringify(body),
  });
  if (!response.ok || response.body === null) {
    const payload: unknown = await response.json().catch(() => null);
    throw new Error(messageOf(payload));
  }
  for await (const event of readServerSentEvents(response.body)) {
    onEvent(event);
  }
};
