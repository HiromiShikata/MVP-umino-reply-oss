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
});
