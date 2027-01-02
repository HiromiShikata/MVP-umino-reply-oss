import { describe, expect, it } from 'vitest';
import type { RuntimePort } from '../../domain/usecase/adapter-interface/RuntimePort';
import type { SqlClient, SqlValue } from '../repository/SqlClient';
import { d1CallEndedNotifier } from './d1CallEndedNotifier';

const runtime: RuntimePort = {
  nowIso: () => '2026-12-28T00:00:00.000Z',
  newId: () => 'delivery-1',
  newSecret: () => 'secret',
  hashSecret: async (value) => value,
};

const sqlFixture = (rows: readonly unknown[]): SqlClient & { calls: { sql: string; params: readonly SqlValue[] }[] } => {
  const calls: { sql: string; params: readonly SqlValue[] }[] = [];
  let index = 0;
  return {
    calls,
    async all<T>(sql, params = []) {
      calls.push({ sql, params });
      return (rows[index++] ?? []) as T[];
    },
    async first<T>(sql, params = []) {
      calls.push({ sql, params });
      return (rows[index++] ?? null) as T | null;
    },
    async run(sql, params = []) {
      calls.push({ sql, params });
    },
  };
};

describe('d1CallEndedNotifier', () => {
  it('inserts one immediately-due pending delivery per active destination and does not send', async () => {
    const sql = sqlFixture([
      [
        { id: 'destination-email', tenant_id: 'tenant-1', state: 'active' },
        { id: 'destination-stopped', tenant_id: 'tenant-1', state: 'stopped' },
        { id: 'destination-slack', tenant_id: 'tenant-1', state: 'active' },
      ],
    ]);
    const notifier = d1CallEndedNotifier({ sql, runtime, reportUnexpectedError: async () => undefined });
    await notifier.notify({ tenantId: 'tenant-1', inquiryId: 'call-1' });
    const inserts = sql.calls.filter(({ sql: query }) => /insert into notification_deliveries/i.test(query));
    expect(inserts).toHaveLength(2);
    expect(inserts.every(({ params }) => params.includes('call-1'))).toBe(true);
    expect(inserts.every(({ params }) => params.includes('pending'))).toBe(true);
    expect(inserts.every(({ params }) => params.includes(null))).toBe(true);
  });

  it('is idempotent and never throws when storage reports an error', async () => {
    const calls: string[] = [];
    const sql: SqlClient = {
      async all() {
        return [{ id: 'destination-1', state: 'active' }];
      },
      async first() {
        return null;
      },
      async run(query) {
        calls.push(query);
        throw new Error('unique constraint');
      },
    };
    const reportUnexpectedError = async () => undefined;
    const notifier = d1CallEndedNotifier({ sql, runtime, reportUnexpectedError });
    await expect(notifier.notify({ tenantId: 'tenant-1', inquiryId: 'call-1' })).resolves.toBeUndefined();
    await expect(notifier.notify({ tenantId: 'tenant-1', inquiryId: 'call-1' })).resolves.toBeUndefined();
    expect(calls.length).toBeGreaterThan(0);
  });
});
