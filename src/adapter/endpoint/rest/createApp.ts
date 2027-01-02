import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { HTTPException } from 'hono/http-exception';
import { API_V1_ENDPOINTS, type EndpointDefinition } from '../../../contract/v1/endpoints';
import type { AppBindings } from './AppContext';
import { authorizeEndpoint, SESSION_COOKIE_NAME } from './authorization';
import { apiError } from './errorResponse';
import { createHandlerRegistry } from './handlerRegistry';
import type { HandlerDependencies } from './handlerSupport';
import { sessionResolver } from './sessionResolver';
import { UNRELEASED_CONTRACT_ENDPOINT_IDS, UNRELEASED_IMPLEMENTED_ENDPOINT_IDS } from './unreleasedEndpoints';

export type AppOptions = HandlerDependencies;

export const createApp = (options: AppOptions): Hono<AppBindings> => {
  const resolve = sessionResolver(options);
  const handlers = createHandlerRegistry(options);

  const app = new Hono<AppBindings>();
  app.use('*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    c.header('X-Content-Type-Options', 'nosniff');
    const token = getCookie(c, SESSION_COOKIE_NAME);
    c.set('session', token === undefined ? null : await resolve(token));
    return next();
  });

  for (const endpoint of API_V1_ENDPOINTS as readonly EndpointDefinition[]) {
    const isPhoneReceptionUnreleasedEndpoint =
      (endpoint.id.startsWith('industry.') || endpoint.id.startsWith('callerCompany.')) &&
      options.phoneReceptionState !== 'released';
    const isReleased = options.inquiryServiceState === 'released';
    if (!isReleased && endpoint.id !== 'service.release.read' && !UNRELEASED_CONTRACT_ENDPOINT_IDS.has(endpoint.id)) {
      continue;
    }
    const fullPath = `/api/v1${endpoint.path}`;
    const handler =
      !isPhoneReceptionUnreleasedEndpoint &&
      endpoint.implemented &&
      (isReleased || UNRELEASED_IMPLEMENTED_ENDPOINT_IDS.has(endpoint.id))
        ? handlers[endpoint.id]
        : undefined;
    app.on(endpoint.method, fullPath, authorizeEndpoint(endpoint), handler ?? ((c) => apiError(c, 'not_implemented')));
  }

  app.notFound((c) => apiError(c, 'not_found'));
  app.onError(async (error) => {
    if (error instanceof HTTPException) return error.getResponse();
    await options.reportUnexpectedError?.(error);
    return new Response('Internal Server Error', { status: 500 });
  });
  return app;
};
