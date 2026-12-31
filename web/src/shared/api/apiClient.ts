import type { ApiErrorBody } from '../../../../src/contract/v1/dto';

const communicationFailureMessage = '通信に失敗しました。もう一度お試しください。';

export type ApiResult<T> =
  | { readonly ok: true; readonly status: number; readonly data: T }
  | {
      readonly ok: false;
      readonly status: number;
      readonly message: string;
      readonly code: ApiErrorBody['error']['code'] | 'communication_failed';
    };

export const apiRequest = async <T>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<ApiResult<T>> => {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    console.error(error);
    return {
      ok: false,
      status: 0,
      code: 'communication_failed',
      message: communicationFailureMessage,
    };
  }
  if (response.status === 204) {
    return { ok: true, status: response.status, data: undefined as T };
  }
  const payload = (await response.json().catch(() => undefined)) as T | ApiErrorBody | null | undefined;
  if (response.ok) {
    if (payload === undefined) {
      console.error('API response body could not be read', { path, status: response.status });
      return {
        ok: false,
        status: response.status,
        code: 'communication_failed',
        message: communicationFailureMessage,
      };
    }
    return { ok: true, status: response.status, data: payload as T };
  }
  const error = (payload as ApiErrorBody | null | undefined)?.error;
  if (error === undefined) {
    console.error('API response failed', { path, status: response.status });
    return {
      ok: false,
      status: response.status,
      code: 'communication_failed',
      message: communicationFailureMessage,
    };
  }
  return {
    ok: false,
    status: response.status,
    code: error.code,
    message: error.message,
  };
};
