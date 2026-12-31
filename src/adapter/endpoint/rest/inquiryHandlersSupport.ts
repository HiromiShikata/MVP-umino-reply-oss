import type { z } from 'zod';
import type { AppBindings } from './AppContext';
import { apiError } from './errorResponse';

export const parseJson = async <T>(
  c: import('hono').Context<AppBindings>,
  schema: z.ZodType<T>,
): Promise<{ ok: true; value: T } | { ok: false; response: Response }> => {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    return { ok: false, response: apiError(c, 'invalid_input') };
  }
  const parsed = schema.safeParse(raw);
  return parsed.success
    ? { ok: true, value: parsed.data }
    : { ok: false, response: apiError(c, 'invalid_input', '入力を確かめてください。') };
};
