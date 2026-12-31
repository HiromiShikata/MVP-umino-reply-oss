import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import { API_V1_ENDPOINTS, type EndpointDefinition } from '../../../contract/v1/endpoints';
import { webCryptoPasswordHasher } from '../../crypto/WebCryptoPasswordHasher';
import { webCryptoRuntime } from '../../crypto/WebCryptoRuntime';
import { d1SqlClient } from '../../repository/d1/D1SqlClient';
import { createApp } from './createApp';
import {
  FIXTURE_HASH_ITERATIONS,
  FIXTURE_PASSWORD,
  fixtureSeedSql,
  MIGRATIONS_PATH,
  SIGN_IN_EMAIL,
  TENANT_OTHER,
  TENANT_SAMPLE_KOBO,
} from './testing/AppFixture';
import { createInMemoryRecordingFileStore } from './testing/InMemoryRecordingFileStore';

type TestEnvironment = { DB: D1Database };

const proxies: (() => Promise<void>)[] = [];
let fixturePromise: ReturnType<typeof initializeD1Fixture> | undefined;

const splitSqlStatements = (sql: string): string[] => {
  const statements: string[] = [];
  let statementStart = 0;
  let parentheses = 0;
  let quote: string | null = null;
  for (let index = 0; index < sql.length; index += 1) {
    const character = sql[index];
    if (quote !== null) {
      if (character === quote && sql[index - 1] !== '\\') {
        quote = null;
      }
      continue;
    }
    if (character === "'" || character === '"') {
      quote = character;
      continue;
    }
    if (character === '(') {
      parentheses += 1;
    } else if (character === ')') {
      parentheses -= 1;
    } else if (character === ';' && parentheses === 0) {
      const statement = sql.slice(statementStart, index).trim();
      if (statement.length > 0 && (!/^CREATE TRIGGER/i.test(statement) || /\bEND$/i.test(statement))) {
        statements.push(statement);
        statementStart = index + 1;
      }
    }
  }
  const trailing = sql.slice(statementStart).trim();
  if (trailing.length > 0) {
    statements.push(trailing);
  }
  return statements;
};

afterAll(async () => {
  await Promise.all(proxies.splice(0).map((dispose) => dispose()));
});

const initializeD1Fixture = async () => {
  const proxy = await getPlatformProxy<TestEnvironment>({ persist: false, remoteBindings: false });
  proxies.push(proxy.dispose);
  const migrationPaths = readdirSync(MIGRATIONS_PATH)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => resolve(MIGRATIONS_PATH, name));
  for (const migrationPath of migrationPaths) {
    const migrationSql = readFileSync(migrationPath, 'utf8').replace(/^\s*--.*$/gm, '');
    for (const statement of splitSqlStatements(migrationSql)) {
      await proxy.env.DB.prepare(statement).run();
    }
  }
  const hasher = webCryptoPasswordHasher(FIXTURE_HASH_ITERATIONS);
  const passwordHash = await hasher.hash(FIXTURE_PASSWORD);
  for (const statement of splitSqlStatements(fixtureSeedSql(passwordHash))) {
    await proxy.env.DB.prepare(statement).run();
  }
  const app = createApp({
    sql: d1SqlClient(proxy.env.DB),
    runtime: webCryptoRuntime(),
    passwordHasher: webCryptoPasswordHasher(FIXTURE_HASH_ITERATIONS),
    recordings: createInMemoryRecordingFileStore(),
    secureCookies: false,
    publicBaseUrl: 'https://reply.example.test',
    inquiryServiceState: 'released',
  });
  return { app, db: proxy.env.DB };
};

const createD1Fixture = () => {
  if (!fixturePromise) {
    throw new Error('D1 fixture was not initialized');
  }
  return fixturePromise;
};

beforeAll(async () => {
  fixturePromise = initializeD1Fixture();
  await fixturePromise;
}, 120000);

const request = (app: ReturnType<typeof createApp>, endpoint: EndpointDefinition, path: string, cookie: string) =>
  app.request(path, {
    method: endpoint.method,
    headers: {
      cookie,
      ...(endpoint.method === 'GET' ? {} : { 'content-type': 'application/json' }),
    },
    ...(endpoint.method === 'GET' ? {} : { body: '{}' }),
  });

const tenantPath = (endpoint: EndpointDefinition, tenantId: string): string =>
  `/api/v1${endpoint.path}`
    .replace(':tenantId', tenantId)
    .replace(':inquiryId', 'inquiry-1')
    .replace(':messageId', 'message-1')
    .replace(':knowledgeDocumentId', 'knowledge-1')
    .replace(':userId', 'user-staff')
    .replace(':roleId', 'role-staff')
    .replace(':invitationToken', 'invitation-1')
    .replace(':siteCode', 'site-1');

const UNKNOWN_TENANT_ID = 'tenant-unknown-0000';
const STAFF_HELD_PERMISSION = 'InquiryHandling';

const tenantEndpoints = API_V1_ENDPOINTS.filter(({ path }) => path.startsWith('/tenants/:tenantId'));
const endpointLabel = (endpoint: EndpointDefinition): string => `${endpoint.id} (${endpoint.method} ${endpoint.path})`;
const hasSubIdPathParameter = (endpoint: EndpointDefinition): boolean =>
  endpoint.path.replace('/tenants/:tenantId', '').includes(':');

const signInCookie = async (app: ReturnType<typeof createApp>, email: string): Promise<string> => {
  const response = await app.request('/api/v1/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: FIXTURE_PASSWORD }),
  });
  const cookie = response.headers.get('set-cookie')?.split(';')[0];
  expect(cookie).toBeTruthy();
  return cookie as string;
};

describe('acceptance criteria: roles, permissions and tenant isolation', { timeout: 60_000 }, () => {
  it('returns 403 to SuperAdmin on every tenant-scoped endpoint, including signedIn endpoints', async () => {
    const { app } = await createD1Fixture();
    expect(tenantEndpoints.length).toBeGreaterThan(0);
    const superAdminCookie = await signInCookie(app, SIGN_IN_EMAIL.superAdmin);
    const failures: string[] = [];
    for (const endpoint of tenantEndpoints) {
      const response = await request(app, endpoint, tenantPath(endpoint, TENANT_SAMPLE_KOBO), superAdminCookie);
      if (response.status !== 403) {
        failures.push(`${endpointLabel(endpoint)} returned ${response.status}, expected 403`);
      }
    }
    expect(failures).toEqual([]);
  });

  it("returns 404 for another tenant's id and for an unknown tenant id on every tenant-scoped endpoint", async () => {
    const { app } = await createD1Fixture();
    expect(tenantEndpoints.length).toBeGreaterThan(0);
    const ownerCookie = await signInCookie(app, SIGN_IN_EMAIL.owner);
    const failures: string[] = [];
    for (const endpoint of tenantEndpoints) {
      for (const tenantId of [TENANT_OTHER, UNKNOWN_TENANT_ID]) {
        const response = await request(app, endpoint, tenantPath(endpoint, tenantId), ownerCookie);
        if (response.status !== 404) {
          failures.push(`${endpointLabel(endpoint)} with tenant ${tenantId} returned ${response.status}, expected 404`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it('lets the owner of TENANT_SAMPLE_KOBO past the tenant and permission checks on every endpoint without a sub-id', async () => {
    const { app } = await createD1Fixture();
    const endpointsWithoutSubId = tenantEndpoints.filter((endpoint) => !hasSubIdPathParameter(endpoint));
    expect(endpointsWithoutSubId.length).toBeGreaterThan(0);
    const ownerCookie = await signInCookie(app, SIGN_IN_EMAIL.owner);
    const failures: string[] = [];
    for (const endpoint of endpointsWithoutSubId) {
      const response = await request(app, endpoint, tenantPath(endpoint, TENANT_SAMPLE_KOBO), ownerCookie);
      if (response.status === 403 || response.status === 404) {
        failures.push(`${endpointLabel(endpoint)} returned ${response.status}, expected neither 403 nor 404`);
      }
    }
    expect(failures).toEqual([]);
  });

  it('returns 403 to a staff user without a permission and allows the permission the staff user holds', async () => {
    const { app } = await createD1Fixture();
    const permissionEndpoints = tenantEndpoints.filter((endpoint) => endpoint.auth.kind === 'permission');
    expect(permissionEndpoints.length).toBeGreaterThan(0);
    const staffCookie = await signInCookie(app, SIGN_IN_EMAIL.staff);
    const failures: string[] = [];
    for (const endpoint of permissionEndpoints) {
      if (endpoint.auth.kind !== 'permission') {
        continue;
      }
      const held = endpoint.auth.permission === STAFF_HELD_PERMISSION;
      const response = await request(app, endpoint, tenantPath(endpoint, TENANT_SAMPLE_KOBO), staffCookie);
      const denied = response.status === 403;
      if (denied === held) {
        failures.push(
          `${endpointLabel(endpoint)} (permission ${endpoint.auth.permission}) returned ${response.status}, ` +
            (held
              ? 'expected not 403 because the staff user holds it'
              : 'expected 403 because the staff user lacks it'),
        );
      }
    }
    expect(failures).toEqual([]);
  });
});
