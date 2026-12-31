import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from './apiClient';

describe('apiRequest', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    { status: 200, body: { value: 'ok' }, expected: { ok: true, status: 200, data: { value: 'ok' } } },
    { status: 204, body: null, expected: { ok: true, status: 204, data: undefined } },
  ])('returns successful response $status', async ({ status, body, expected }) => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(body === null ? null : JSON.stringify(body), { status })),
    );
    await expect(apiRequest('GET', '/account')).resolves.toEqual(expected);
  });

  it('sends JSON and same-origin credentials', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({}), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await apiRequest('POST', '/session', { email: 'person@example.com', password: 'password' });
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'person@example.com', password: 'password' }),
    });
  });

  it('returns a communication failure when the network request rejects', async () => {
    const networkError = new TypeError('network failure');
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(networkError));
    await expect(apiRequest('GET', '/account')).resolves.toEqual({
      ok: false,
      status: 0,
      code: 'communication_failed',
      message: '通信に失敗しました。もう一度お試しください。',
    });
    expect(consoleErrorSpy).toHaveBeenCalledWith(networkError);
  });

  it.each([
    {
      status: 401,
      body: { error: { code: 'unauthorized', message: '認証に失敗しました。' } },
      code: 'unauthorized',
      message: '認証に失敗しました。',
    },
    {
      status: 500,
      body: { error: { code: 'internal_error', message: '内部エラー' } },
      code: 'internal_error',
      message: '内部エラー',
    },
    { status: 404, body: {}, code: 'communication_failed', message: '通信に失敗しました。もう一度お試しください。' },
    { status: 400, body: null, code: 'communication_failed', message: '通信に失敗しました。もう一度お試しください。' },
  ])('maps error $status', async ({ status, body, code, message }) => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(body === null ? 'not json' : JSON.stringify(body), { status })),
    );
    await expect(apiRequest('GET', '/account')).resolves.toEqual({ ok: false, status, code, message });
  });

  it.each([
    { name: 'an empty 200 body', text: '' },
    { name: 'a 200 body that is not JSON', text: 'not json' },
    { name: 'a 201 body that is not JSON', text: '<html>', status: 201 },
  ])('returns a communication failure for $name', async ({ text, status = 200 }) => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(text, { status })));
    await expect(apiRequest('POST', '/roles', { name: 'role' })).resolves.toEqual({
      ok: false,
      status,
      code: 'communication_failed',
      message: '通信に失敗しました。もう一度お試しください。',
    });
    expect(consoleErrorSpy).toHaveBeenCalled();
  });

  it('keeps a 204 response without a body as success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    await expect(apiRequest('DELETE', '/roles/1')).resolves.toEqual({
      ok: true,
      status: 204,
      data: undefined,
    });
  });
});
