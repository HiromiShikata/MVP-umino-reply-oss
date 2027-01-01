import type { DatabaseSync } from 'node:sqlite';
import type { SqlClient, SqlValue } from '../SqlClient';

export const nodeSqliteClient = (database: DatabaseSync): SqlClient => ({
  async all<T>(sql: string, params: readonly SqlValue[] = []): Promise<T[]> {
    return database.prepare(sql).all(...params) as T[];
  },
  async first<T>(sql: string, params: readonly SqlValue[] = []): Promise<T | null> {
    const row = database.prepare(sql).get(...params);
    return (row as T | undefined) ?? null;
  },
  async run(sql: string, params: readonly SqlValue[] = []): Promise<void> {
    database.prepare(sql).run(...params);
  },
});
