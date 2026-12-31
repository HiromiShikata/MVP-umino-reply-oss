import { describe, expect, it } from 'vitest';
import type { RuntimePort } from '../../domain/usecase/adapter-interface/RuntimePort';
import { createFixtureDatabase } from '../endpoint/rest/testing/AppFixture';
import { nodeSqliteClient } from '../repository/sqlite/NodeSqliteClient';
import { d1OutboxMailPort } from './D1OutboxMailPort';

const runtime: RuntimePort = {
  nowIso: () => '2026-12-29T00:00:00Z',
  newId: () => 'mail-1',
  newSecret: () => 'unused',
  hashSecret: async () => 'unused',
};

describe('d1OutboxMailPort', () => {
  it.each([['visitorReply'], ['staffHandoffNotice'], ['invitation']] as const)(
    'stores a %s mail with its kind in mail_outbox',
    async (kind) => {
      const { db } = await createFixtureDatabase();
      const port = d1OutboxMailPort({ sql: nodeSqliteClient(db), runtime });

      await port.send({ kind, to: 'visitor@example.test', subject: '件名', body: '本文' });

      expect(db.prepare('SELECT id, kind, to_address, subject, body, created_at FROM mail_outbox').all()).toEqual([
        {
          id: 'mail-1',
          kind,
          to_address: 'visitor@example.test',
          subject: '件名',
          body: '本文',
          created_at: '2026-12-29T00:00:00Z',
        },
      ]);
    },
  );

  it('rejects a kind outside the three mail kinds', async () => {
    const { db } = await createFixtureDatabase();
    const port = d1OutboxMailPort({ sql: nodeSqliteClient(db), runtime });

    await expect(
      port.send({ kind: 'unknown' as 'invitation', to: 'a@example.test', subject: '件名', body: '本文' }),
    ).rejects.toThrow();
  });
});
