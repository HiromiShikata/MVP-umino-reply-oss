import { describe, expect, it } from 'vitest';
import type { SqlValue } from '../SqlClient';
import { d1SqlClient } from './D1SqlClient';

type Prepared = {
  bind: (...values: unknown[]) => Prepared;
  all: <T>() => Promise<{ results: T[] }>;
  first: <T>() => Promise<T | null>;
  run: () => Promise<void>;
};

const fakeDatabase = (rows: unknown[], first: unknown) => {
  const calls: { sql: string; params: unknown[]; operation: string }[] = [];
  const currentCall = () => {
    const call = calls[calls.length - 1];
    if (call === undefined) {
      throw new Error('prepare was not called');
    }
    return call;
  };
  const prepared: Prepared = {
    bind(...values) {
      currentCall().params = values;
      return prepared;
    },
    async all<T>() {
      currentCall().operation = 'all';
      return { results: rows as T[] };
    },
    async first<T>() {
      currentCall().operation = 'first';
      return first as T | null;
    },
    async run() {
      currentCall().operation = 'run';
    },
  };
  const database = {
    prepare(sql: string) {
      calls.push({ sql, params: [], operation: 'prepare' });
      return prepared;
    },
  } as unknown as D1Database;
  return { calls, database };
};

describe('d1SqlClient', () => {
  it.each([
    {
      name: 'all',
      invoke: (client: ReturnType<typeof d1SqlClient>, params: readonly SqlValue[]) =>
        client.all<{ id: string }>('SELECT id FROM users WHERE id = ?', params),
      rows: [{ id: 'user-1' }],
      first: null,
      operation: 'all',
      expected: [{ id: 'user-1' }],
    },
    {
      name: 'first',
      invoke: (client: ReturnType<typeof d1SqlClient>, params: readonly SqlValue[]) =>
        client.first<{ id: string }>('SELECT id FROM users WHERE id = ?', params),
      rows: [],
      first: { id: 'user-1' },
      operation: 'first',
      expected: { id: 'user-1' },
    },
    {
      name: 'run',
      invoke: (client: ReturnType<typeof d1SqlClient>, params: readonly SqlValue[]) =>
        client.run('DELETE FROM users WHERE id = ?', params),
      rows: [],
      first: null,
      operation: 'run',
      expected: undefined,
    },
  ])('prepares, binds and delegates $name', async ({ invoke, rows, first, operation, expected }) => {
    const fake = fakeDatabase(rows, first);
    expect(await invoke(d1SqlClient(fake.database), ['user-1'])).toEqual(expected);
    expect(fake.calls).toEqual([
      {
        sql: operation === 'run' ? 'DELETE FROM users WHERE id = ?' : 'SELECT id FROM users WHERE id = ?',
        params: ['user-1'],
        operation,
      },
    ]);
  });
});
