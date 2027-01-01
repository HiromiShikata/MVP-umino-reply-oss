import { productNameOf } from '../../domain/policy/ProductName';
import type { RuntimePort } from '../../domain/usecase/adapter-interface/RuntimePort';
import type { SqlClient } from '../repository/SqlClient';

export const OPERATOR_ERROR_MAIL_KIND = 'operatorError';
export const operatorErrorMailSubject = (productName: string): string => `${productName} でエラーが起きました`;
export const operatorErrorDigestSubject = (productName: string): string => `${productName} で昨日起きたエラーの件数`;

export const operatorErrorMailBody = (input: {
  productName: string;
  kind: string;
  occurredAt: string;
  errorName: string;
}): string =>
  `${[
    `${input.productName} で運営者への通知が必要なエラーが起きました。`,
    `種類: ${input.kind}`,
    `発生時刻（UTC）: ${input.occurredAt}`,
    `エラーの種類: ${input.errorName}`,
    '問い合わせの本文、名前、連絡先、秘密の値はこのメールに含めていません。',
  ].join('\n')}\n`;

export const operatorErrorDigestBody = (input: {
  productName: string;
  kind: string;
  utcDay: string;
  count: number;
  errorName: string;
}): string =>
  `${[
    `${input.productName} で同じ種類のエラーが 1 日に何度も起きました。`,
    `種類: ${input.kind}`,
    `発生した日（UTC）: ${input.utcDay}`,
    `件数: ${input.count}`,
    `エラーの種類（最後の 1 件）: ${input.errorName}`,
    '問い合わせの本文、名前、連絡先、秘密の値はこのメールに含めていません。',
  ].join('\n')}\n`;

export const errorNameOf = (error: unknown): string => (error instanceof Error ? error.name : typeof error);

export const enqueueOperatorErrorMail = async (input: {
  readonly to: string | undefined;
  readonly productName?: string;
  readonly sql: SqlClient;
  readonly runtime: RuntimePort;
  readonly kind: string;
  readonly error: unknown;
}): Promise<void> => {
  if (!input.to) throw new Error('OPERATOR_ERROR_MAIL_TO is required');
  const occurredAt = input.runtime.nowIso();
  await input.sql.run(
    'INSERT INTO mail_outbox (id, to_address, subject, body, kind, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [
      input.runtime.newId(),
      input.to,
      operatorErrorMailSubject(productNameOf(input.productName)),
      operatorErrorMailBody({
        productName: productNameOf(input.productName),
        kind: input.kind,
        occurredAt,
        errorName: errorNameOf(input.error),
      }),
      OPERATOR_ERROR_MAIL_KIND,
      occurredAt,
    ],
  );
};

export const recordRepeatedOperatorError = async (input: {
  readonly sql: SqlClient;
  readonly runtime: RuntimePort;
  readonly kind: string;
  readonly error: unknown;
}): Promise<void> => {
  const utcDay = input.runtime.nowIso().slice(0, 10);
  await input.sql.run(
    `INSERT INTO operator_error_digest (kind, utc_day, count, error_name, sent) VALUES (?, ?, 1, ?, 0)
     ON CONFLICT (kind, utc_day) DO UPDATE SET count = count + 1, error_name = excluded.error_name`,
    [input.kind, utcDay, errorNameOf(input.error)],
  );
};

type DigestRow = { kind: string; utc_day: string; count: number; error_name: string };

export const flushOperatorErrorDigest = async (input: {
  readonly to: string | undefined;
  readonly productName?: string;
  readonly sql: SqlClient;
  readonly runtime: RuntimePort;
}): Promise<void> => {
  const today = input.runtime.nowIso().slice(0, 10);
  const rows = await input.sql.all<DigestRow>(
    'SELECT kind, utc_day, count, error_name FROM operator_error_digest WHERE sent = 0 AND utc_day < ? ORDER BY utc_day, kind',
    [today],
  );
  if (rows.length === 0) return;
  if (!input.to) throw new Error('OPERATOR_ERROR_MAIL_TO is required');
  const to = input.to;
  for (const row of rows) {
    const createdAt = input.runtime.nowIso();
    await input.sql.run(
      'INSERT INTO mail_outbox (id, to_address, subject, body, kind, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [
        input.runtime.newId(),
        to,
        operatorErrorDigestSubject(productNameOf(input.productName)),
        operatorErrorDigestBody({
          productName: productNameOf(input.productName),
          kind: row.kind,
          utcDay: row.utc_day,
          count: row.count,
          errorName: row.error_name,
        }),
        OPERATOR_ERROR_MAIL_KIND,
        createdAt,
      ],
    );
    await input.sql.run('UPDATE operator_error_digest SET sent = 1 WHERE kind = ? AND utc_day = ?', [
      row.kind,
      row.utc_day,
    ]);
  }
};
