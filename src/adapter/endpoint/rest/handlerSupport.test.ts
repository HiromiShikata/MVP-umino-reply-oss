import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { AppBindings } from './AppContext';
import type { Handler } from './handlerSupport';
import { parseJson } from './handlerSupport';

const invoke = async (handler: Handler, body: unknown) => {
  const app = new Hono<AppBindings>();
  app.post('/', handler);
  return app.fetch(
    new Request('http://localhost/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
};

describe('parseJson', () => {
  it.each([
    { name: 'malformed JSON', body: '{', message: '入力を確かめてください。' },
    { name: 'schema mismatch', body: { value: 1 }, message: '入力を確かめてください。' },
  ])('returns invalid_input for $name', async ({ body, message }) => {
    const handler: Handler = async (c) => {
      const parsed = await parseJson(c, z.object({ value: z.string() }));
      return parsed.ok ? c.json(parsed.value) : parsed.response;
    };
    const response = await invoke(handler, body);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { code: 'invalid_input', message } });
  });

  it('returns the parsed value', async () => {
    const response = await invoke(
      async (c) => {
        const parsed = await parseJson(c, z.object({ value: z.string() }));
        return parsed.ok ? c.json(parsed.value) : parsed.response;
      },
      { value: 'ok' },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ value: 'ok' });
  });
});
