import { describe, expect, it } from 'vitest';
import type { RuntimePort } from '../../domain/usecase/adapter-interface/RuntimePort';
import { createFixtureDatabase } from '../endpoint/rest/testing/AppFixture';
import { nodeSqliteClient } from '../repository/sqlite/NodeSqliteClient';
import {
  enqueueOperatorErrorMail,
  flushOperatorErrorDigest,
  operatorErrorDigestBody,
  operatorErrorDigestSubject,
  operatorErrorMailBody,
  operatorErrorMailSubject,
  recordRepeatedOperatorError,
} from './OperatorErrorMail';

const runtime: RuntimePort = {
  nowIso: () => '2026-12-31T00:00:00Z',
  newId: () => 'mail-operator-1',
  newSecret: () => 'secret',
  hashSecret: async () => 'hash',
};

describe('enqueueOperatorErrorMail', () => {
  it.each([
    {
      name: 'queues one operator mail with the error kind and error name only',
      to: 'operator@example.test',
      error: new TypeError('boom with 山田太郎 and yamada@example.test'),
      expectedRows: [
        {
          id: 'mail-operator-1',
          to_address: 'operator@example.test',
          kind: 'operatorError',
          created_at: '2026-12-31T00:00:00Z',
        },
      ],
    },
  ])('$name', async ({ to, error, expectedRows }) => {
    const { db } = await createFixtureDatabase();
    await enqueueOperatorErrorMail({ to, sql: nodeSqliteClient(db), runtime, kind: 'scheduled task failed', error });
    const rows = db.prepare('SELECT id, to_address, kind, body, created_at FROM mail_outbox').all() as Array<{
      id: string;
      to_address: string;
      kind: string;
      body: string;
      created_at: string;
    }>;
    expect(rows.map(({ body: _body, ...rest }) => rest)).toEqual(expectedRows);
    expect(rows[0]?.body).toContain('種類: scheduled task failed');
    expect(rows[0]?.body).toContain('エラーの種類: TypeError');
    expect(rows[0]?.body).not.toContain('山田太郎');
    expect(rows[0]?.body).not.toContain('yamada@example.test');
  });

  it('refuses to queue when no operator address is configured', async () => {
    const { db } = await createFixtureDatabase();
    await expect(
      enqueueOperatorErrorMail({ to: undefined, sql: nodeSqliteClient(db), runtime, kind: 'k', error: new Error('x') }),
    ).rejects.toThrow('OPERATOR_ERROR_MAIL_TO is required');
    expect(db.prepare('SELECT COUNT(*) AS count FROM mail_outbox').get()).toMatchObject({ count: 0 });
  });

  it('builds the body without inquiry text, names or secrets', () => {
    const body = operatorErrorMailBody({
      productName: 'Example Reply',
      kind: 'k',
      occurredAt: '2026-12-31T00:00:00Z',
      errorName: 'Error',
    });
    expect(body).toContain('発生時刻（UTC）: 2026-12-31T00:00:00Z');
    expect(body).toContain('問い合わせの本文、名前、連絡先、秘密の値はこのメールに含めていません。');
  });
});

describe('operator digest for repeating errors', () => {
  const runtimeAt = (nowIso: string): RuntimePort => ({ ...runtime, nowIso: () => nowIso });

  it('counts repeats within a UTC day without queuing mail, then queues one mail with the count the next day', async () => {
    const { db } = await createFixtureDatabase();
    const sql = nodeSqliteClient(db);
    await recordRepeatedOperatorError({
      sql,
      runtime: runtimeAt('2026-12-31T01:00:00Z'),
      kind: 'AI answer failed',
      error: new TypeError('a'),
    });
    await recordRepeatedOperatorError({
      sql,
      runtime: runtimeAt('2026-12-31T23:59:00Z'),
      kind: 'AI answer failed',
      error: new RangeError('b'),
    });
    await flushOperatorErrorDigest({ to: 'operator@example.test', sql, runtime: runtimeAt('2026-12-31T23:59:30Z') });
    expect(db.prepare('SELECT COUNT(*) AS count FROM mail_outbox').get()).toMatchObject({ count: 0 });

    await flushOperatorErrorDigest({ to: 'operator@example.test', sql, runtime: runtimeAt('2027-01-01T00:00:10Z') });
    await flushOperatorErrorDigest({ to: 'operator@example.test', sql, runtime: runtimeAt('2027-01-01T00:01:10Z') });
    const rows = db.prepare('SELECT subject, body, kind, to_address FROM mail_outbox').all() as Array<{
      subject: string;
      body: string;
      kind: string;
      to_address: string;
    }>;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'operatorError', to_address: 'operator@example.test' });
    expect(rows[0]?.body).toContain('種類: AI answer failed');
    expect(rows[0]?.body).toContain('発生した日（UTC）: 2026-12-31');
    expect(rows[0]?.body).toContain('件数: 2');
    expect(rows[0]?.body).toContain('エラーの種類（最後の 1 件）: RangeError');
  });

  it('refuses to flush the digest when no operator address is configured', async () => {
    const { db } = await createFixtureDatabase();
    const sql = nodeSqliteClient(db);
    await recordRepeatedOperatorError({
      sql,
      runtime: runtimeAt('2026-12-31T10:00:00Z'),
      kind: 'AI answer failed',
      error: new Error('x'),
    });
    await expect(
      flushOperatorErrorDigest({ to: undefined, sql, runtime: runtimeAt('2027-01-01T00:00:00Z') }),
    ).rejects.toThrow('OPERATOR_ERROR_MAIL_TO is required');
    expect(db.prepare('SELECT sent FROM operator_error_digest').get()).toMatchObject({ sent: 0 });
  });
});

describe('operator error mail product name', () => {
  it.each([
    { name: 'a configured product name', productName: 'Example Reply' },
    { name: 'the sample product name', productName: 'Stellar Dune Reply' },
  ])('names $name in the subjects and bodies', ({ productName }) => {
    expect(operatorErrorMailSubject(productName)).toBe(`${productName} でエラーが起きました`);
    expect(operatorErrorDigestSubject(productName)).toBe(`${productName} で昨日起きたエラーの件数`);
    expect(
      operatorErrorMailBody({ productName, kind: 'k', occurredAt: '2026-12-31T00:00:00Z', errorName: 'Error' }),
    ).toContain(`${productName} で運営者への通知が必要なエラーが起きました。`);
    expect(
      operatorErrorDigestBody({ productName, kind: 'k', utcDay: '2026-12-31', count: 2, errorName: 'Error' }),
    ).toContain(`${productName} で同じ種類のエラーが 1 日に何度も起きました。`);
  });
});
