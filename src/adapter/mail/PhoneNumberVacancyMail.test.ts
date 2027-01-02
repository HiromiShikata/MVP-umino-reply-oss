import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import type { RuntimePort } from '../../domain/usecase/adapter-interface/RuntimePort';
import type { SqlClient } from '../repository/SqlClient';
import { nodeSqliteClient } from '../repository/sqlite/NodeSqliteClient';
import { phoneNumberVacancyMail } from './PhoneNumberVacancyMail';

const root = new URL('../../../', import.meta.url).pathname;

const createDatabaseThroughMigration0025 = (): DatabaseSync => {
  const database = new DatabaseSync(':memory:');
  const migrationNames = readdirSync(`${root}migrations/`)
    .filter((name) => name.endsWith('.sql') && name.slice(0, 4) <= '0025')
    .sort();
  for (const name of migrationNames) {
    database.exec(readFileSync(`${root}migrations/${name}`, 'utf8'));
  }
  return database;
};

const runtime: RuntimePort = {
  nowIso: () => '2027-01-02T00:00:00.000Z',
  newId: () => 'mail-phone-vacancy-1',
  newSecret: () => 'unused',
  hashSecret: async () => 'unused',
};

const createNotifier = (
  to: string | undefined,
): { db: DatabaseSync; sql: SqlClient; notifier: ReturnType<typeof phoneNumberVacancyMail> } => {
  const db = createDatabaseThroughMigration0025();
  const sql = nodeSqliteClient(db);
  return { db, sql, notifier: phoneNumberVacancyMail({ to, sql, runtime }) };
};

describe('phoneNumberVacancyMail', () => {
  it('queues one no-vacancy mail with the configured destination and runtime values', async () => {
    const { db, notifier } = createNotifier('operator@example.test');

    await notifier.notifyNoVacancy();

    const row = db.prepare('SELECT id, to_address, subject, body, kind, created_at FROM mail_outbox').get() as {
      id: string;
      to_address: string;
      subject: string;
      body: string;
      kind: string;
      created_at: string;
    };
    expect(row.id).toBe('mail-phone-vacancy-1');
    expect(row.to_address).toBe('operator@example.test');
    expect(row.kind).toBe('phoneNumberVacancy');
    expect(row.subject).not.toBe('');
    expect(row.body.toLowerCase()).toContain('no phone number is vacant');
    expect(row.created_at).toBe('2027-01-02T00:00:00.000Z');
    expect(row.body).not.toContain('tenant');
    expect(row.body).not.toContain('+815000000001');
  });

  it('queues one low-vacancy mail containing the remaining vacancy count', async () => {
    const { db, notifier } = createNotifier('operator@example.test');

    await notifier.notifyLowVacancy(2);

    const row = db.prepare('SELECT body, kind FROM mail_outbox').get() as { body: string; kind: string };
    expect(row.kind).toBe('phoneNumberVacancy');
    expect(row.body).toContain('2');
    expect(row.body.toLowerCase()).toContain('number of vacant numbers is low');
    expect(row.body).not.toContain('tenant');
    expect(row.body).not.toContain('+815000000001');
  });

  it.each([
    { name: 'undefined destination', to: undefined },
    { name: 'empty destination', to: '' },
  ])('rejects both notifications when the destination is $name', async ({ to }) => {
    const noVacancy = createNotifier(to);
    await expect(noVacancy.notifier.notifyNoVacancy()).rejects.toThrow();
    expect(noVacancy.db.prepare('SELECT COUNT(*) AS count FROM mail_outbox').get()).toEqual({ count: 0 });

    const lowVacancy = createNotifier(to);
    await expect(lowVacancy.notifier.notifyLowVacancy(2)).rejects.toThrow();
    expect(lowVacancy.db.prepare('SELECT COUNT(*) AS count FROM mail_outbox').get()).toEqual({ count: 0 });
  });
});
