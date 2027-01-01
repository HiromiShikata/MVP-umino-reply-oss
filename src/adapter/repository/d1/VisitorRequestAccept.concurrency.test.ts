import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import { DEFAULT_VISITOR_REQUESTS_PER_MINUTE } from '../../../domain/policy/VisitorRequestRate';
import type { RuntimePort } from '../../../domain/usecase/adapter-interface/RuntimePort';
import { visitorRequestAccept } from '../../../domain/usecase/visitor/VisitorRequestAccept';
import { d1SqlClient } from './D1SqlClient';
import { d1VisitorRequestRepository } from './D1VisitorRequestRepository';

type TestEnvironment = { DB: D1Database };

const NOW = '2026-12-29T00:01:00.000Z';

let disposeProxy: (() => Promise<void>) | undefined;
let db: D1Database;

const createTable = async (database: D1Database) => {
  await database
    .prepare(
      'CREATE TABLE visitor_requests (id TEXT PRIMARY KEY NOT NULL, source_key TEXT NOT NULL, requested_at TEXT NOT NULL)',
    )
    .run();
};

beforeAll(async () => {
  const proxy = await getPlatformProxy<TestEnvironment>({ persist: false, remoteBindings: false });
  disposeProxy = proxy.dispose;
  db = proxy.env.DB;
  await createTable(db);
}, 120000);

afterAll(async () => {
  await disposeProxy?.();
});

const runtimeWithIds = (prefix: string): RuntimePort => {
  let counter = 0;
  return {
    nowIso: () => NOW,
    newId: () => `${prefix}-${counter++}`,
    newSecret: () => 'unused',
    hashSecret: async () => 'unused',
  };
};

const acceptFor = (prefix: string) =>
  visitorRequestAccept({
    visitorRequestRepository: d1VisitorRequestRepository(d1SqlClient(db)),
    runtime: runtimeWithIds(prefix),
    limitPerMinute: DEFAULT_VISITOR_REQUESTS_PER_MINUTE,
  });

const countRows = async (sourceKey: string) => {
  const row = await db
    .prepare('SELECT COUNT(*) AS total FROM visitor_requests WHERE source_key = ?')
    .bind(sourceKey)
    .first<{ total: number }>();
  return row?.total ?? 0;
};

describe('visitorRequestAccept under simultaneous requests from one source (local D1)', () => {
  it('accepts exactly the limit when 11 requests arrive at the same moment, and refuses the 11th', async () => {
    const source = 'source-simultaneous';
    const accept = acceptFor('simultaneous');
    const results = await Promise.all(Array.from({ length: 11 }, () => accept(source)));
    const accepted = results.filter((result) => result.ok).length;
    const refused = results.filter((result) => !result.ok).length;
    expect({ accepted, refused }).toEqual({ accepted: 10, refused: 1 });
    expect(await countRows(source)).toBe(10);
  }, 60000);

  it('keeps sources independent when they send at the same moment', async () => {
    const accept = acceptFor('independent');
    const sources = ['source-a', 'source-b'];
    const results = await Promise.all(
      sources.flatMap((source) =>
        Array.from({ length: 11 }, () => accept(source).then((result) => ({ source, result }))),
      ),
    );
    for (const source of sources) {
      const own = results.filter((entry) => entry.source === source);
      expect(own.filter((entry) => entry.result.ok).length).toBe(10);
      expect(await countRows(source)).toBe(10);
    }
  }, 60000);
});
