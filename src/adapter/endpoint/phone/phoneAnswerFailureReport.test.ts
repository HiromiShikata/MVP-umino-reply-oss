import { describe, expect, it, vi } from 'vitest';
import type { RuntimePort } from '../../../domain/usecase/adapter-interface/RuntimePort';
import { nodeSqliteClient } from '../../repository/sqlite/NodeSqliteClient';
import { createFixtureDatabase } from '../rest/testing/AppFixture';
import { phoneAnswerFailureReporter } from './phoneAnswerFailureReport';

const runtime: RuntimePort = {
  nowIso: () => '2026-12-31T00:00:00Z',
  newId: () => 'operator-error-1',
  newSecret: () => 'secret',
  hashSecret: async () => 'hash',
};

describe('phoneAnswerFailureReporter', () => {
  it('records a phone AI answer failure with the web answer failure kind and never rejects', async () => {
    const { db } = await createFixtureDatabase();
    const report = phoneAnswerFailureReporter({ sql: nodeSqliteClient(db), runtime });

    await expect(report(new Error('private inquiry text'))).resolves.toBeUndefined();
    expect(db.prepare('SELECT kind, utc_day, count, error_name FROM operator_error_digest').all()).toEqual([
      { kind: 'AI answer failed', utc_day: '2026-12-31', count: 1, error_name: 'Error' },
    ]);
  });

  it('logs the reporting failure name and never rejects when recording fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const report = phoneAnswerFailureReporter({
      sql: { run: vi.fn().mockRejectedValue(new Error('database failed')) } as never,
      runtime,
    });

    await expect(report(new TypeError('secret text'))).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalledWith('phone answer failure was not counted', 'Error');
    errorSpy.mockRestore();
  });
});
