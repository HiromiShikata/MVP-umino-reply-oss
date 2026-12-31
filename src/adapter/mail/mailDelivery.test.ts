import { describe, expect, it } from 'vitest';
import type { RuntimePort } from '../../domain/usecase/adapter-interface/RuntimePort';
import { createFixtureDatabase } from '../endpoint/rest/testing/AppFixture';
import { nodeSqliteClient } from '../repository/sqlite/NodeSqliteClient';
import { mailDelivery } from './mailDelivery';

describe('mailDelivery', () => {
  const runtime: RuntimePort = {
    nowIso: () => '2026-12-29T00:00:00Z',
    newId: () => 'id',
    newSecret: () => 'secret',
    hashSecret: async () => 'hash',
  };
  it('selects Cloudflare delivery when configured', async () => {
    const { db } = await createFixtureDatabase();
    const sent: unknown[] = [];
    const delivery = mailDelivery({
      email: {
        send: async (message) => {
          sent.push(message);
        },
      },
      from: 'from@example.test',
      publicBaseUrl: 'https://reply.example.test',
      sql: nodeSqliteClient(db),
      runtime,
    });
    await delivery.mail.send({ kind: 'invitation', to: 'to@example.test', subject: 's', body: 'b' });
    expect(sent).toHaveLength(1);
  });
  it.each([
    ['https://reply.example.test', 'EMAIL'],
    ['http://localhost:8787', 'MAIL_FROM'],
  ])('rejects invalid mail configuration %s', async (publicBaseUrl, name) => {
    const { db } = await createFixtureDatabase();
    const options = {
      publicBaseUrl,
      sql: nodeSqliteClient(db),
      runtime,
      ...(name === 'MAIL_FROM' ? { email: { send: async () => undefined } } : {}),
    };
    expect(() => mailDelivery(options)).toThrow(name);
  });
});
