import { Hono } from 'hono';
import type { PasswordHasherPort } from '../../../../domain/usecase/adapter-interface/PasswordHasherPort';
import type { RuntimePort } from '../../../../domain/usecase/adapter-interface/RuntimePort';
import type { ResolvedSession } from '../../../../domain/usecase/session/SessionResolve';
import type { SqlClient, SqlValue } from '../../../repository/SqlClient';
import type { AppBindings } from '../AppContext';
import type { Handler, HandlerDependencies, HandlerMap } from '../handlerSupport';
import { createInMemoryRecordingFileStore } from './InMemoryRecordingFileStore';

export class FakeSql implements SqlClient {
  readonly calls: { method: 'all' | 'first' | 'run'; sql: string; params: readonly SqlValue[] }[] = [];
  private firstIndex = 0;
  private allIndex = 0;
  constructor(
    private readonly firstRows: readonly unknown[] = [],
    private readonly allRows: readonly unknown[] = [],
  ) {}
  async all<T>(sql: string, params: readonly SqlValue[] = []): Promise<T[]> {
    this.calls.push({ method: 'all', sql, params });
    const row = this.allRows[this.allIndex++] ?? [];
    return (Array.isArray(row) ? row : [row]) as T[];
  }
  async first<T>(sql: string, params: readonly SqlValue[] = []): Promise<T | null> {
    this.calls.push({ method: 'first', sql, params });
    return (this.firstRows[this.firstIndex++] as T | undefined) ?? null;
  }
  async run(sql: string, params: readonly SqlValue[] = []): Promise<void> {
    this.calls.push({ method: 'run', sql, params });
  }
}

export const runtime: RuntimePort = {
  nowIso: () => '2026-12-30T00:00:00Z',
  newId: () => 'generated-id',
  newSecret: () => 'generated-secret',
  hashSecret: async (secret) => `hash:${secret}`,
};

export const passwordHasher: PasswordHasherPort = {
  hash: async (password) => `password:${password}`,
  verify: async (password, passwordHash) => passwordHash === `password:${password}`,
};

export const session: ResolvedSession = {
  user: {
    id: 'user-1',
    tenantId: 'tenant-1',
    roleId: 'role-1',
    roleKind: 'owner',
    email: 'owner@example.com',
    displayName: 'Owner',
    status: 'active',
  },
  actor: { userId: 'user-1', tenantId: 'tenant-1', roleKind: 'owner', permissions: [] },
  permissions: [],
};

export const dependencies = (sql: SqlClient): HandlerDependencies => ({
  sql,
  runtime,
  passwordHasher,
  secureCookies: false,
  publicBaseUrl: 'https://reply.example.test',
  inquiryServiceState: 'released',
  recordings: createInMemoryRecordingFileStore(),
});

export const getHandler = (handlers: HandlerMap, id: string): Handler => {
  const handler = handlers[id];
  if (handler === undefined) throw new Error(`Missing handler: ${id}`);
  return handler;
};

export const invokeHandler = async (
  handler: Handler,
  options: {
    method?: string;
    path?: string;
    route?: string;
    body?: unknown;
    session?: ResolvedSession | null;
    cookie?: string;
  } = {},
) => {
  const app = new Hono<AppBindings>();
  app.use('*', async (c, next) => {
    c.set('session', options.session === undefined ? null : options.session);
    await next();
  });
  app.on(options.method ?? 'GET', options.route ?? options.path ?? '/', handler);
  const request = new Request(`http://localhost${options.path ?? '/'}`, {
    method: options.method ?? 'GET',
    headers: {
      ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(options.cookie === undefined ? {} : { Cookie: options.cookie }),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  return app.fetch(request);
};
