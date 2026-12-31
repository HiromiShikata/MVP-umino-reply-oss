import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import type { AppBindings } from './AppContext';
import { apiError, respondUseCaseError } from './errorResponse';

const cases = [
  ['unauthenticated', 401, 'ログインしてください。'],
  ['invalid_credentials', 401, 'メールアドレスかパスワードが正しくありません。'],
  ['forbidden', 403, 'この操作をする権限がありません。'],
  ['not_found', 404, '見つかりません。'],
  ['invalid_input', 400, '入力を確かめてください。'],
  ['conflict', 409, '同じ内容が既にあります。'],
  ['too_many_requests', 429, 'しばらく待ってから、もう一度ログインしてください。'],
  ['not_implemented', 501, 'この機能はまだ提供されていません。'],
] as const;

describe('error responses', () => {
  it.each(cases)('maps %s to its status and Japanese message', async (code, status, message) => {
    const app = new Hono<AppBindings>();
    app.get('/', (c) => apiError(c, code));
    const response = await app.fetch(new Request('http://localhost/'));
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: { code, message } });
  });

  it('uses an explicit message', async () => {
    const app = new Hono<AppBindings>();
    app.get('/', (c) => apiError(c, 'invalid_input', '具体的な入力エラー'));
    expect(await (await app.fetch(new Request('http://localhost/'))).json()).toEqual({
      error: { code: 'invalid_input', message: '具体的な入力エラー' },
    });
  });

  it.each([
    [{ code: 'conflict', message: '重複しています。' }, 409, '重複しています。'],
    [{ code: 'invalid_input', message: '値が不正です。' }, 400, '値が不正です。'],
    [{ code: 'not_found' }, 404, '見つかりません。'],
  ] as const)('maps a use case error', async (error, status, message) => {
    const app = new Hono<AppBindings>();
    app.get('/', (c) => respondUseCaseError(c, error));
    const response = await app.fetch(new Request('http://localhost/'));
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: { code: error.code, message } });
  });
});
