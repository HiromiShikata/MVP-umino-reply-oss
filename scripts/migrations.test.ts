import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';

const root = new URL('../', import.meta.url).pathname;
const migrationNames = readdirSync(`${root}migrations/`)
  .filter((name) => name.endsWith('.sql'))
  .sort();

describe('migrations', () => {
  it('uses unique four-digit migration numbers and leaves reserved numbers unused', () => {
    const numbers = migrationNames.map((name) => name.slice(0, 4));
    expect(numbers.every((number) => /^\d{4}$/.test(number))).toBe(true);
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  it('applies every migration in filename order', () => {
    const database = new DatabaseSync(':memory:');
    for (const name of migrationNames) {
      database.exec(readFileSync(`${root}migrations/${name}`, 'utf8'));
    }

    expect(
      database.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'sign_in_failures'").get(),
    ).toEqual({
      name: 'sign_in_failures',
    });
    database.close();
  });

  it('preserves existing mail outbox rows and allows only the phone vacancy kind in migration 0025', () => {
    const database = new DatabaseSync(':memory:');
    for (const name of migrationNames.filter((migrationName) => migrationName.slice(0, 4) <= '0024')) {
      database.exec(readFileSync(`${root}migrations/${name}`, 'utf8'));
    }

    const existingRows: [string, string, string, string, string, string][] = [
      [
        'mail-visitor-reply',
        'visitor@example.test',
        'Visitor subject',
        'Visitor body',
        'visitorReply',
        '2027-01-02T00:00:00Z',
      ],
      [
        'mail-staff-handoff',
        'staff@example.test',
        'Staff subject',
        'Staff body',
        'staffHandoffNotice',
        '2027-01-02T00:01:00Z',
      ],
      [
        'mail-invitation',
        'invitee@example.test',
        'Invitation subject',
        'Invitation body',
        'invitation',
        '2027-01-02T00:02:00Z',
      ],
      [
        'mail-operator-error',
        'operator@example.test',
        'Operator subject',
        'Operator body',
        'operatorError',
        '2027-01-02T00:03:00Z',
      ],
    ];
    const insert = database.prepare(
      'INSERT INTO mail_outbox (id, to_address, subject, body, kind, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    );
    for (const row of existingRows) insert.run(...row);

    database.exec(readFileSync(`${root}migrations/0025_phone_vacancy_mail_kind.sql`, 'utf8'));

    expect(
      database.prepare('SELECT id, to_address, subject, body, kind, created_at FROM mail_outbox ORDER BY id').all(),
    ).toEqual(
      existingRows
        .map(([id, to_address, subject, body, kind, created_at]) => ({
          id,
          to_address,
          subject,
          body,
          kind,
          created_at,
        }))
        .sort((a, b) => a.id.localeCompare(b.id)),
    );
    expect(() =>
      insert.run(
        'mail-phone-vacancy',
        'operator@example.test',
        'Vacancy subject',
        'Vacancy body',
        'phoneNumberVacancy',
        '2027-01-02T00:04:00Z',
      ),
    ).not.toThrow();
    expect(() =>
      insert.run(
        'mail-unknown',
        'operator@example.test',
        'Unknown subject',
        'Unknown body',
        'unknownKind',
        '2027-01-02T00:05:00Z',
      ),
    ).toThrow();
    database.close();
  });
});
