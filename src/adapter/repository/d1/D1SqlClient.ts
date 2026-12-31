import type { SqlClient, SqlValue } from '../SqlClient';

export const d1SqlClient = (database: D1Database): SqlClient => ({
  async all<T>(sql: string, params: readonly SqlValue[] = []): Promise<T[]> {
    const result = await database
      .prepare(sql)
      .bind(...params)
      .all<T>();
    return result.results;
  },
  async first<T>(sql: string, params: readonly SqlValue[] = []): Promise<T | null> {
    return database
      .prepare(sql)
      .bind(...params)
      .first<T>();
  },
  async run(sql: string, params: readonly SqlValue[] = []): Promise<void> {
    await database
      .prepare(sql)
      .bind(...params)
      .run();
  },
});
