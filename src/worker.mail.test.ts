import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SQLInputValue } from 'node:sqlite';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it, vi } from 'vitest';
import { unstable_readConfig } from 'wrangler';
import { MIGRATIONS_PATH } from './adapter/endpoint/rest/testing/AppFixture';
import worker from './worker';

const migratedDatabase = (): DatabaseSync => {
  const db = new DatabaseSync(':memory:');
  for (const name of readdirSync(MIGRATIONS_PATH)
    .filter((file) => file.endsWith('.sql'))
    .sort()) {
    db.exec(readFileSync(resolve(MIGRATIONS_PATH, name), 'utf8'));
  }
  return db;
};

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

const scheduledEnv = (database: ReturnType<typeof d1Database>, send: () => Promise<unknown>) => ({
  DB: database,
  ASSETS: { fetch: async () => new Response() },
  EMAIL: { send },
  MAIL_FROM: 'noreply@example.test',
  PUBLIC_BASE_URL: 'https://reply.example.test',
  OPERATOR_ERROR_MAIL_TO: 'operator@example.test',
  INQUIRY_SERVICE_STATE: 'released',
});

describe('worker', () => {
  it('resolves the default environment configuration through Wrangler', () => {
    const config = unstable_readConfig({ config: 'wrangler.jsonc' });

    expect(config.vars?.PUBLIC_BASE_URL).toBeUndefined();
    expect(config.send_email).toEqual([]);
    expect(config.triggers?.crons).toContain('* * * * *');
  });

  it('resolves the production environment configuration through Wrangler', () => {
    const config = unstable_readConfig({ config: 'wrangler.jsonc', env: 'production' });
    const database = config.d1_databases?.find(({ binding }) => binding === 'DB');

    expect(config.vars?.PUBLIC_BASE_URL).toBe('https://reply.sample-kobo.example.com');
    expect(config.vars?.MAIL_FROM).toBe('noreply@reply.example.com');
    expect(config.send_email).toContainEqual({ name: 'EMAIL' });
    expect(database).toBeDefined();
    expect(config.triggers?.crons).toContain('* * * * *');
  });

  it('accepts resolved production bindings for requests and scheduled delivery', async () => {
    const database = {
      prepare: () => ({
        bind: () => ({
          all: async () => ({ results: [] }),
          first: async () => null,
          run: async () => undefined,
        }),
      }),
    };
    const env = {
      DB: database,
      ASSETS: { fetch: async () => new Response() },
      EMAIL: { send: async () => undefined },
      MAIL_FROM: 'noreply@reply.example.com',
      PUBLIC_BASE_URL: 'https://reply.sample-kobo.example.com',
      INQUIRY_SERVICE_STATE: 'released',
    };

    const response = await worker.fetch(
      new Request('https://reply.sample-kobo.example.com/api/v1/session'),
      env as never,
    );
    await worker.scheduled({ cron: '* * * * *', scheduledTime: Date.now(), type: 'scheduled' } as never, env as never);

    expect(response).toBeInstanceOf(Response);
  });

  it('rejects API requests when PUBLIC_BASE_URL is absent', async () => {
    const request = new Request('https://request-host.example/api/v1/session');
    await expect(
      worker.fetch(request, {
        DB: {},
        ASSETS: { fetch: async () => new Response() },
        INQUIRY_SERVICE_STATE: 'released',
      } as never),
    ).rejects.toThrow('PUBLIC_BASE_URL');
  });

  it('rejects a public API host without EMAIL before touching the database', async () => {
    const database = new Proxy(
      {},
      {
        get() {
          throw new Error('DB touched');
        },
      },
    );
    const request = new Request('https://reply.example.test/api/v1/session');

    await expect(
      worker.fetch(request, {
        DB: database,
        ASSETS: { fetch: async () => new Response() },
        PUBLIC_BASE_URL: 'http://localhost:8787',
        INQUIRY_SERVICE_STATE: 'released',
      } as never),
    ).rejects.toThrow('EMAIL');
  });

  it('delivers an invitation queued by production seed on the one-minute schedule', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-31T12:00:00.000Z') });
    try {
      const db = migratedDatabase();
      db.exec(
        "INSERT INTO mail_outbox (id, to_address, subject, body, kind, created_at) VALUES ('seed-invitation', 'owner@example.test', '招待のお知らせ', 'seed body', 'invitation', '2026-12-31T00:00:00.000Z')",
      );
      const send = vi.fn(async () => undefined);

      await worker.scheduled({ cron: '* * * * *' } as ScheduledController, scheduledEnv(d1Database(db), send) as never);

      expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: 'owner@example.test', text: 'seed body' }));
      expect(db.prepare("SELECT body FROM mail_outbox WHERE id = 'seed-invitation'").get()).toEqual({ body: '' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('summarizes repeated one-minute delivery failures once per day', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-31T12:00:00.000Z') });
    try {
      const db = migratedDatabase();
      db.exec(
        "INSERT INTO mail_outbox (id, to_address, subject, body, kind, created_at) VALUES ('undeliverable', 'visitor@example.test', 's', 'fictional inquiry', 'visitorReply', '2026-12-31T12:00:00.000Z')",
      );
      const send = vi.fn(async () => {
        throw new Error('delivery failed');
      });
      const env = scheduledEnv(d1Database(db), send);

      await expect(worker.scheduled({ cron: '* * * * *' } as ScheduledController, env as never)).rejects.toThrow();
      await expect(worker.scheduled({ cron: '* * * * *' } as ScheduledController, env as never)).rejects.toThrow();
      expect(db.prepare("SELECT COUNT(*) AS count FROM mail_outbox WHERE kind = 'operatorError'").get()).toEqual({
        count: 0,
      });
      expect(db.prepare('SELECT kind, utc_day, count FROM operator_error_digest').all()).toEqual([
        { kind: 'mail delivery failed', utc_day: '2026-12-31', count: 2 },
      ]);

      vi.setSystemTime(new Date('2027-01-01T00:01:00.000Z'));
      await expect(worker.scheduled({ cron: '* * * * *' } as ScheduledController, env as never)).rejects.toThrow();
      const summaries = db.prepare("SELECT kind, body FROM mail_outbox WHERE kind = 'operatorError'").all() as Array<{
        kind: string;
        body: string;
      }>;
      expect(summaries).toHaveLength(1);
      expect(summaries[0]?.body).toContain('件数: 2');
      expect(summaries[0]?.body).not.toContain('fictional inquiry');
    } finally {
      vi.useRealTimers();
    }
  });
});
