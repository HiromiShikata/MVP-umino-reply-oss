import { readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { withDatabaseSnapshot } from './database-snapshot.mjs';
import { requiredEnvironment } from './helpers';

export const localDatabaseFile = (): string => {
  const directory = join(requiredEnvironment('ACCEPTANCE_LOCAL_DB_DIR'), 'v3', 'd1', 'miniflare-D1DatabaseObject');
  const main = readdirSync(directory).find((name) => name.endsWith('.sqlite') && !name.startsWith('metadata'));
  if (!main) throw new Error(`no local D1 database file under ${directory}`);
  return join(directory, main);
};

export const queryLocalDatabase = <T extends Record<string, unknown>>(sql: string): T[] => {
  const file = localDatabaseFile();
  return withDatabaseSnapshot(
    file,
    (snapshotFile) => {
      const database = new DatabaseSync(snapshotFile);
      try {
        return database.prepare(sql).all() as T[];
      } finally {
        database.close();
      }
    },
    tmpdir(),
  );
};

export const writeLocalDatabase = (sql: string): void => {
  const database = new DatabaseSync(localDatabaseFile(), { timeout: 3_000 });
  try {
    if (Number(database.prepare(sql).run().changes) === 0) throw new Error('the local database write changed no row');
  } finally {
    database.close();
  }
};

export const mailLinkTo = async (address: string, kind: string, pattern: RegExp): Promise<string> => {
  const deadline = Date.now() + 3_000;
  for (;;) {
    const rows = queryLocalDatabase<{ body: string }>(
      `SELECT body FROM mail_outbox WHERE to_address = '${address.replaceAll("'", "''")}' AND kind = '${kind}' ORDER BY created_at DESC`,
    );
    for (const row of rows) {
      const link = row.body.match(pattern)?.[0];
      if (link) return link;
    }
    if (Date.now() >= deadline) throw new Error(`no ${kind} mail with a link reached the local outbox`);
    await new Promise((done) => setTimeout(done, 300));
  }
};
