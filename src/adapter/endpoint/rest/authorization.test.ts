import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import type { EndpointDefinition } from '../../../contract/v1/endpoints';
import type { AppBindings } from './AppContext';
import { authorizeEndpoint } from './authorization';
import { session } from './testing/HandlerHarness';

const endpoint = (auth: EndpointDefinition['auth'], path = '/') =>
  ({
    id: 'test',
    method: 'GET',
    path,
    auth,
    implemented: true,
  }) as EndpointDefinition;

const run = async (
  definition: EndpointDefinition,
  currentSession: typeof session | null,
  route: string,
  requestPath = route,
) => {
  const app = new Hono<AppBindings>();
  app.get(
    route,
    async (c, next) => {
      c.set('session', currentSession);
      await next();
    },
    authorizeEndpoint(definition),
    (c) => c.json({ ok: true }),
  );
  return app.fetch(new Request(`http://localhost${requestPath}`));
};

describe('authorizeEndpoint', () => {
  it.each([
    { name: 'public', auth: { kind: 'public' } as const, currentSession: null, status: 200 },
    { name: 'signed-in without session', auth: { kind: 'signedIn' } as const, currentSession: null, status: 401 },
    { name: 'signed-in', auth: { kind: 'signedIn' } as const, currentSession: session, status: 200 },
    { name: 'super admin denied', auth: { kind: 'superAdmin' } as const, currentSession: session, status: 403 },
    {
      name: 'permission allowed for owner',
      auth: { kind: 'permission', permission: 'InquiryHandling' } as const,
      currentSession: session,
      status: 200,
    },
  ])('handles $name without tenant', async ({ auth, currentSession, status }) => {
    const response = await run(endpoint(auth), currentSession, '/');
    expect(response.status).toBe(status);
  });

  it.each([
    { name: 'foreign tenant', auth: { kind: 'signedIn' } as const, status: 404 },
    { name: 'same tenant signed-in', auth: { kind: 'signedIn' } as const, status: 200 },
    {
      name: 'same tenant permission',
      auth: { kind: 'permission', permission: 'InquiryHandling' } as const,
      status: 200,
    },
  ])('handles $name with tenantId', async ({ auth, status }) => {
    const currentSession = {
      ...session,
      actor: { ...session.actor, roleKind: 'custom' as const, permissions: ['InquiryHandling' as const] },
    };
    const tenantId = status === 404 ? 'tenant-2' : 'tenant-1';
    const response = await run(
      endpoint(auth, '/tenants/:tenantId'),
      currentSession,
      '/tenants/:tenantId',
      `/tenants/${tenantId}`,
    );
    expect(response.status).toBe(status);
  });
});
