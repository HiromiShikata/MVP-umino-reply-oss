import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SQLInputValue } from 'node:sqlite';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it, vi } from 'vitest';
import { webCryptoRuntime } from './adapter/crypto/WebCryptoRuntime';
import { MIGRATIONS_PATH } from './adapter/endpoint/rest/testing/AppFixture';
import { TenantDataSchema } from './seed/production/TenantData';
import { tenantDataSeedStatements } from './seed/production/TenantDataSeedStatements';
import worker from './worker';

const d1Database = (db: DatabaseSync) => ({
  prepare(sql: string) {
    let parameters: SQLInputValue[] = [];
    return {
      bind(...values: SQLInputValue[]) {
        parameters = values;
        return this;
      },
      async all<T>() {
        return { results: db.prepare(sql).all(...parameters) as T[] };
      },
      async first<T>() {
        return (db.prepare(sql).get(...parameters) as T | undefined) ?? null;
      },
      async run() {
        db.prepare(sql).run(...parameters);
        return {};
      },
    };
  },
});

const SAMPLE_KOBO_PRODUCTION_TENANT_ID = 'tenant-sample-kobo';

const seed = async (db: DatabaseSync): Promise<void> => {
  const sample: unknown = JSON.parse(
    readFileSync(resolve(import.meta.dirname, '../scripts/data/sample-tenant-data.json'), 'utf8'),
  );
  const data = TenantDataSchema.parse({
    ...(sample as object),
    webWidget: { ...(sample as { webWidget: object }).webWidget, allowedOrigin: 'https://site.example.test' },
  });
  for (const statement of tenantDataSeedStatements({
    data,
    productName: 'Example Reply',
    now: new Date().toISOString(),
    superAdminEmail: 'superadmin@example.test',
    ownerEmail: 'owner@example.test',
    runtime: webCryptoRuntime(),
  }))
    db.exec(statement);
};

const seededDatabase = async (): Promise<DatabaseSync> => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  for (const name of readdirSync(MIGRATIONS_PATH)
    .filter((file) => file.endsWith('.sql'))
    .sort()) {
    db.exec(readFileSync(resolve(MIGRATIONS_PATH, name), 'utf8'));
  }
  await seed(db);
  return db;
};

type Message = { to: string; text: string };

const environment = (db: DatabaseSync, send: (message: Message) => Promise<unknown>) => ({
  DB: d1Database(db),
  ASSETS: { fetch: async () => new Response() },
  EMAIL: { send },
  MAIL_FROM: 'noreply@example.test',
  PUBLIC_BASE_URL: 'https://reply.example.test',
  OPERATOR_ERROR_MAIL_TO: 'operator@example.test',
  INQUIRY_SERVICE_STATE: 'released',
});

const runMinute = (env: ReturnType<typeof environment>) =>
  worker.scheduled({ cron: '* * * * *' } as ScheduledController, env as never);

const tokenOf = (message: Message): string => /\/invitations\/([^\s]+)/.exec(message.text)?.[1] ?? '';

const storedText = (db: DatabaseSync): string =>
  (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>)
    .map((table) => JSON.stringify(db.prepare(`SELECT * FROM "${table.name}"`).all()))
    .join('\n');

const count = (db: DatabaseSync, table: string) =>
  (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

describe('seeded invitations', () => {
  it('records only recipients at seed time, also when seeded twice', async () => {
    const db = await seededDatabase();
    await seed(db);

    expect(db.prepare('SELECT email, role_id FROM unsent_invitations ORDER BY email').all()).toEqual([
      { email: 'owner@example.test', role_id: 'role-owner-sample-kobo' },
      { email: 'superadmin@example.test', role_id: 'role-superadmin' },
    ]);
    expect(count(db, 'invitations')).toBe(0);
    expect(count(db, 'mail_outbox')).toBe(0);
  });

  it('keeps no usable link when sending fails and sends a new one on the next run', async () => {
    const db = await seededDatabase();
    const failed: Message[] = [];
    await expect(
      runMinute(
        environment(db, async (message) => {
          failed.push(message);
          throw new Error('delivery failed');
        }),
      ),
    ).rejects.toThrow();

    expect(failed).toHaveLength(2);
    expect(count(db, 'invitations')).toBe(0);
    expect(count(db, 'unsent_invitations')).toBe(2);
    for (const message of failed) expect(storedText(db)).not.toContain(tokenOf(message));
    expect(db.prepare('SELECT kind FROM operator_error_digest').all()).toEqual([{ kind: 'mail delivery failed' }]);

    const sent: Message[] = [];
    await runMinute(environment(db, async (message) => sent.push(message)));

    expect(sent).toHaveLength(2);
    expect(sent.map(tokenOf)).not.toContain(tokenOf(failed[0] as Message));
    expect(sent.map(tokenOf)).not.toContain(tokenOf(failed[1] as Message));
  });

  it('sends each link once, stores only its hash, and the link is accepted for both roles', async () => {
    const db = await seededDatabase();
    const send = vi.fn(async (_message: Message) => undefined);
    const env = environment(db, send);

    await runMinute(env);
    await runMinute(env);

    expect(send).toHaveBeenCalledTimes(2);
    expect(count(db, 'unsent_invitations')).toBe(0);
    for (const [message] of send.mock.calls) {
      const token = tokenOf(message);
      expect(token).not.toBe('');
      expect(storedText(db)).not.toContain(token);
      const response = await worker.fetch(
        new Request(`https://reply.example.test/api/v1/invitations/${token}/accept`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin: 'https://reply.example.test' },
          body: JSON.stringify({ displayName: 'Invited Person', password: 'a-valid-password' }),
        }),
        env as never,
      );
      expect(response.status).toBe(200);
    }
    expect(db.prepare('SELECT email, tenant_id FROM users ORDER BY email').all()).toEqual([
      { email: 'owner@example.test', tenant_id: SAMPLE_KOBO_PRODUCTION_TENANT_ID },
      { email: 'superadmin@example.test', tenant_id: null },
    ]);
  });

  it('drops an unsent record without sending when a valid invitation already exists', async () => {
    const db = await seededDatabase();
    db.exec(
      `INSERT INTO invitations (id, tenant_id, email, role_id, token_hash, status, expires_at, created_at) VALUES ('screen', '${SAMPLE_KOBO_PRODUCTION_TENANT_ID}', 'owner@example.test', 'role-owner-sample-kobo', 'hash', 'pending', '2999-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`,
    );
    const send = vi.fn(async (_message: Message) => undefined);

    await runMinute(environment(db, send));

    expect(send.mock.calls.map(([message]) => message.to)).toEqual(['superadmin@example.test']);
    expect(count(db, 'unsent_invitations')).toBe(0);
  });
});
