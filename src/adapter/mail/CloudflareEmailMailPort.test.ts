import { describe, expect, it, vi } from 'vitest';
import type { RuntimePort } from '../../domain/usecase/adapter-interface/RuntimePort';
import { createFixtureDatabase } from '../endpoint/rest/testing/AppFixture';
import { nodeSqliteClient } from '../repository/sqlite/NodeSqliteClient';
import { cloudflareEmailMailPort, deliverQueuedMail } from './CloudflareEmailMailPort';

const runtime: RuntimePort = {
  nowIso: () => '2026-12-29T00:00:00Z',
  newId: () => 'mail-1',
  newSecret: () => 'secret',
  hashSecret: async () => 'hash',
};

describe('cloudflareEmailMailPort', () => {
  it('sends invitations immediately and queues other mail', async () => {
    const { db } = await createFixtureDatabase();
    const send = vi.fn(async () => undefined);
    const port = cloudflareEmailMailPort({
      email: { send },
      from: 'noreply@example.test',
      sql: nodeSqliteClient(db),
      runtime,
    });
    await port.send({ kind: 'invitation', to: 'to@example.test', subject: '招待', body: '本文' });
    await port.send({ kind: 'staffHandoffNotice', to: 'staff@example.test', subject: '引継ぎ', body: '本文2' });
    expect(send).toHaveBeenCalledWith({
      from: 'noreply@example.test',
      to: 'to@example.test',
      subject: '招待',
      text: '本文',
    });
    expect(db.prepare('SELECT kind, to_address, body FROM mail_outbox').all()).toEqual([
      { kind: 'staffHandoffNotice', to_address: 'staff@example.test', body: '本文2' },
    ]);
  });

  it('delivers queued mail once, empties successful bodies, retries failures, and gives up after 24 hours', async () => {
    const { db } = await createFixtureDatabase();
    db.exec(
      "INSERT INTO mail_outbox (id, to_address, subject, body, kind, created_at) VALUES ('ok', 'ok@example.test', 's', 'body', 'visitorReply', '2026-12-29T00:00:00Z'), ('bad', 'bad@example.test', 's', 'body', 'visitorReply', '2026-12-29T00:00:00Z'), ('old', 'old@example.test', 's', 'body', 'visitorReply', '2026-12-27T23:59:59Z')",
    );
    let attempts = 0;
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const send = async (message: { to: string }) => {
      attempts += 1;
      if (message.to === 'bad@example.test') throw new Error('failed');
    };
    await expect(
      deliverQueuedMail({ email: { send }, from: 'from@example.test', sql: nodeSqliteClient(db), runtime }),
    ).rejects.toThrow();
    expect(db.prepare('SELECT id, body FROM mail_outbox ORDER BY id').all()).toEqual([
      { id: 'bad', body: 'body' },
      { id: 'ok', body: '' },
      { id: 'old', body: 'body' },
    ]);
    expect(attempts).toBe(2);
    error.mockRestore();
  });

  it('does not store an invitation when binding send fails', async () => {
    const { db } = await createFixtureDatabase();
    const port = cloudflareEmailMailPort({
      email: {
        send: vi.fn(async () => {
          throw new Error('send failed');
        }),
      },
      from: 'noreply@example.test',
      sql: nodeSqliteClient(db),
      runtime,
    });
    await expect(
      port.send({ kind: 'invitation', to: 'to@example.test', subject: '招待', body: '本文' }),
    ).rejects.toThrow('send failed');
    expect(db.prepare('SELECT COUNT(*) AS count FROM mail_outbox').get()).toMatchObject({ count: 0 });
  });

  it('queues an operator error mail when queued mail is given up', async () => {
    const { db } = await createFixtureDatabase();
    db.exec(
      "INSERT INTO mail_outbox (id, to_address, subject, body, kind, created_at) VALUES ('old', 'old@example.test', 's', 'body', 'visitorReply', '2026-12-27T23:59:59Z')",
    );
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await deliverQueuedMail({
      email: { send: async () => undefined },
      from: 'from@example.test',
      sql: nodeSqliteClient(db),
      runtime,
      operatorErrorTo: 'operator@example.test',
    });
    expect(db.prepare("SELECT to_address, kind FROM mail_outbox WHERE kind = 'operatorError'").all()).toEqual([
      { to_address: 'operator@example.test', kind: 'operatorError' },
    ]);
    error.mockRestore();
  });

  it('does not queue an operator mail about an operator mail that was given up', async () => {
    const { db } = await createFixtureDatabase();
    db.exec(
      "INSERT INTO mail_outbox (id, to_address, subject, body, kind, created_at) VALUES ('old', 'operator@example.test', 's', 'body', 'operatorError', '2026-12-27T23:59:59Z')",
    );
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await deliverQueuedMail({
      email: { send: async () => undefined },
      from: 'from@example.test',
      sql: nodeSqliteClient(db),
      runtime,
      operatorErrorTo: 'operator@example.test',
    });
    expect(db.prepare('SELECT COUNT(*) AS count FROM mail_outbox').get()).toMatchObject({ count: 1 });
    error.mockRestore();
  });
});

describe('deliverQueuedMail for an abandoned send', () => {
  it('queues one operator mail per abandoned send, keeps delivering the rest, and reports a missing operator address', async () => {
    const { db } = await createFixtureDatabase();
    const sql = nodeSqliteClient(db);
    db.prepare(
      "INSERT INTO mail_outbox (id, to_address, subject, body, kind, created_at) VALUES ('old', 'old@example.test', 's', 'b', 'visitorReply', '2026-12-29T00:00:00Z'), ('new', 'new@example.test', 's', 'b', 'visitorReply', '2026-12-31T00:00:00Z')",
    ).run();
    const send = vi.fn(async () => undefined);
    const laterRuntime: RuntimePort = { ...runtime, nowIso: () => '2026-12-31T00:00:00Z' };
    const input = {
      email: { send },
      from: 'noreply@example.test',
      sql,
      runtime: laterRuntime,
      operatorErrorTo: undefined,
    };
    await expect(deliverQueuedMail(input)).rejects.toThrow('queued mail delivery failed');
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: 'new@example.test' }));
    const kept = db.prepare("SELECT body FROM mail_outbox WHERE id = 'old'").get();
    expect(kept).toMatchObject({ body: 'b' });
    await deliverQueuedMail({ ...input, operatorErrorTo: 'operator@example.test' });
    await deliverQueuedMail({ ...input, operatorErrorTo: 'operator@example.test' });
    expect(db.prepare("SELECT COUNT(*) AS count FROM mail_outbox WHERE kind = 'operatorError'").get()).toMatchObject({
      count: 1,
    });
    expect(db.prepare("SELECT body FROM mail_outbox WHERE id = 'old'").get()).toMatchObject({ body: '' });
  });
});
