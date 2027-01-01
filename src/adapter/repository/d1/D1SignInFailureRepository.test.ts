import { describe, expect, it } from 'vitest';
import type { SignInFailure } from '../../../domain/entity/sign-in-failure/SignInFailure';
import type { SqlClient, SqlValue } from '../SqlClient';
import { d1SignInFailureRepository } from './D1SignInFailureRepository';

const fakeSql = (rows: unknown[] = []) => {
  const calls: { kind: string; sql: string; params: readonly SqlValue[] }[] = [];
  const sql: SqlClient = {
    async all<T>(statement: string, params = []) {
      calls.push({ kind: 'all', sql: statement, params });
      return rows as T[];
    },
    async first<T>() {
      return null as T | null;
    },
    async run(statement: string, params = []) {
      calls.push({ kind: 'run', sql: statement, params });
    },
  };
  return { calls, sql };
};

describe('d1SignInFailureRepository', () => {
  it('inserts, lists and maps sign-in failures', async () => {
    const failure: SignInFailure = {
      id: 'failure-1',
      email: 'owner@example.test',
      clientAddress: '192.0.2.1',
      occurredAt: '2026-12-30T00:00:00Z',
    };
    const fake = fakeSql([
      {
        id: 'failure-1',
        email: 'owner@example.test',
        client_address: '192.0.2.1',
        occurred_at: '2026-12-30T00:00:00Z',
      },
    ]);
    const repository = d1SignInFailureRepository(fake.sql);
    await repository.insert(failure);
    expect(await repository.listByEmailSince('owner@example.test', '2026-12-29T00:00:00Z')).toEqual([failure]);
    expect(fake.calls).toEqual([
      {
        kind: 'run',
        sql: 'INSERT INTO sign_in_failures (id, email, client_address, occurred_at) VALUES (?, ?, ?, ?)',
        params: ['failure-1', 'owner@example.test', '192.0.2.1', '2026-12-30T00:00:00Z'],
      },
      {
        kind: 'all',
        sql: 'SELECT id, email, client_address, occurred_at FROM sign_in_failures WHERE email = ? AND occurred_at > ?',
        params: ['owner@example.test', '2026-12-29T00:00:00Z'],
      },
    ]);
  });

  it.each([
    {
      name: 'deleteById',
      invoke: (r: ReturnType<typeof d1SignInFailureRepository>) => r.deleteById('failure-1'),
      sql: 'DELETE FROM sign_in_failures WHERE id = ?',
      params: ['failure-1'],
    },
    {
      name: 'deleteByEmailAndClientAddress',
      invoke: (r: ReturnType<typeof d1SignInFailureRepository>) =>
        r.deleteByEmailAndClientAddress('owner@example.test', '192.0.2.1'),
      sql: 'DELETE FROM sign_in_failures WHERE email = ? AND client_address = ?',
      params: ['owner@example.test', '192.0.2.1'],
    },
    {
      name: 'deleteOccurredBefore',
      invoke: (r: ReturnType<typeof d1SignInFailureRepository>) =>
        r.deleteOccurredBefore('owner@example.test', '2026-12-29T00:00:00Z'),
      sql: 'DELETE FROM sign_in_failures WHERE email = ? AND occurred_at <= ?',
      params: ['owner@example.test', '2026-12-29T00:00:00Z'],
    },
  ])('passes parameters for $name', async ({ invoke, sql, params }) => {
    const fake = fakeSql();
    await invoke(d1SignInFailureRepository(fake.sql));
    expect(fake.calls).toEqual([{ kind: 'run', sql, params }]);
  });
});
