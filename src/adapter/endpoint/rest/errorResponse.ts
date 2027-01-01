import type { Context } from 'hono';
import type { ApiErrorBody, ApiErrorCode } from '../../../contract/v1/dto';
import type { UseCaseError } from '../../../domain/usecase/Result';

const STATUS_BY_CODE: Record<ApiErrorCode, 400 | 401 | 403 | 404 | 409 | 410 | 429 | 500 | 501> = {
  unauthenticated: 401,
  invalid_credentials: 401,
  tenant_suspended: 403,
  forbidden: 403,
  not_found: 404,
  invalid_input: 400,
  conflict: 409,
  too_many_requests: 429,
  rate_limited: 429,
  invitation_unavailable: 410,
  mail_failed: 500,
  not_implemented: 501,
};

const DEFAULT_MESSAGE: Record<ApiErrorCode, string> = {
  unauthenticated: 'ログインしてください。',
  invalid_credentials: 'メールアドレスかパスワードが正しくありません。',
  tenant_suspended: 'テナントが停止されています。',
  forbidden: 'この操作をする権限がありません。',
  not_found: '見つかりません。',
  invalid_input: '入力を確かめてください。',
  conflict: '同じ内容が既にあります。',
  too_many_requests: 'しばらく待ってから、もう一度ログインしてください。',
  rate_limited: '少し時間をおいてから送ってください。',
  invitation_unavailable: 'この招待は使えません。期限が過ぎたか、すでに使われています。',
  mail_failed: '招待メールを送れませんでした。招待は作られていません。もう一度お試しください。',
  not_implemented: 'この機能はまだ提供されていません。',
};

export const apiError = (c: Context, code: ApiErrorCode, message?: string) => {
  const body: ApiErrorBody = { error: { code, message: message ?? DEFAULT_MESSAGE[code] } };
  return c.json(body, STATUS_BY_CODE[code]);
};

export const respondUseCaseError = (c: Context, error: UseCaseError) => {
  switch (error.code) {
    case 'conflict':
    case 'invalid_input':
    case 'mail_failed':
      return apiError(c, error.code, error.message);
    default:
      return apiError(c, error.code);
  }
};
