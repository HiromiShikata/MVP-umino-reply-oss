import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';

describe('acceptance contracts', () => {
  it('detects a forbidden word in an R2 object key and blob', async () => {
    const { r2BucketDirectories, scanR2Objects } = await import('../acceptance/forbidden-storage');
    const parent = mkdtempSync(join(tmpdir(), 'acceptance-r2-'));
    const blobDirectory = join(parent, 'v3', 'r2', 'sample-kobo-reply-recordings', 'blobs');
    const databaseDirectory = join(parent, 'v3', 'r2', 'miniflare-R2BucketObject');
    const blob = join(blobDirectory, 'safe-blob');
    const databasePath = join(databaseDirectory, 'objects.sqlite');
    mkdirSync(blobDirectory, { recursive: true });
    mkdirSync(databaseDirectory, { recursive: true });
    writeFileSync(blob, 'planted forbidden phrase');
    const database = new DatabaseSync(databasePath);
    database.exec(`
      CREATE TABLE _mf_objects (
        key TEXT PRIMARY KEY,
        blob_id TEXT,
        version TEXT NOT NULL,
        size INTEGER NOT NULL,
        etag TEXT NOT NULL,
        uploaded INTEGER NOT NULL,
        checksums TEXT NOT NULL,
        http_metadata TEXT NOT NULL,
        custom_metadata TEXT NOT NULL
      )
    `);
    database
      .prepare(
        `INSERT INTO _mf_objects
          (key, blob_id, version, size, etag, uploaded, checksums, http_metadata, custom_metadata)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run('object/planted forbidden phrase', null, 'version', 1, 'etag', 0, '{}', '{}', '{}');
    database.close();
    expect(scanR2Objects(r2BucketDirectories(parent), ['forbidden phrase'])).toEqual({
      objectCount: 1,
      hits: [`${databasePath}:key`, `${blob}:content`],
    });
    rmSync(parent, { recursive: true, force: true });
  });

  it('claudeResult handles command outcomes', async () => {
    const { JudgeUnavailableError, claudeResult } = await import('../acceptance/grounding-judge.mjs');
    const cases = [
      {
        name: 'returns stdout for a successful command',
        input: { status: 0, stdout: 'model output', stderr: '', error: undefined },
        expected: 'model output',
      },
      {
        name: 'throws JudgeUnavailableError for a missing command',
        input: { status: null, stdout: '', stderr: '', error: { code: 'ENOENT' } },
        expected: JudgeUnavailableError,
      },
      {
        name: 'throws JudgeUnavailableError when stdout says not logged in',
        input: { status: 1, stdout: 'Not logged in', stderr: '', error: undefined },
        expected: JudgeUnavailableError,
      },
      {
        name: 'throws JudgeUnavailableError when stderr says not logged in',
        input: { status: 1, stdout: '', stderr: 'Not logged in', error: undefined },
        expected: JudgeUnavailableError,
      },
      {
        name: 'throws a plain Error for another command failure',
        input: { status: 1, stdout: 'stdout detail', stderr: 'stderr detail', error: undefined },
        expected: 'stdout detail\nstderr detail',
      },
    ];
    for (const testCase of cases) {
      if (typeof testCase.expected === 'string') expect(claudeResult(testCase.input)).toBe(testCase.expected);
      else expect(() => claudeResult(testCase.input)).toThrow(testCase.expected);
    }
  });

  it('removes a database snapshot after a successful synchronous read', async () => {
    const { withDatabaseSnapshot } = await import('../acceptance/database-snapshot.mjs');
    const parent = mkdtempSync(join(tmpdir(), 'acceptance-contract-'));
    const database = join(parent, 'database.sqlite');
    writeFileSync(database, 'main');
    writeFileSync(`${database}-wal`, 'wal');
    const copied = withDatabaseSnapshot(
      database,
      (filePath: string) => {
        expect(readFileSync(filePath, 'utf8')).toBe('main');
        expect(readFileSync(`${filePath}-wal`, 'utf8')).toBe('wal');
        return 'read';
      },
      parent,
    );
    expect(copied).toBe('read');
    expect(readdirSync(parent)).toEqual(['database.sqlite', 'database.sqlite-wal']);
    rmSync(parent, { recursive: true, force: true });
  });

  it('removes a database snapshot after a thrown synchronous read', async () => {
    const { withDatabaseSnapshot } = await import('../acceptance/database-snapshot.mjs');
    const parent = mkdtempSync(join(tmpdir(), 'acceptance-contract-'));
    const database = join(parent, 'database.sqlite');
    writeFileSync(database, 'main');
    writeFileSync(`${database}-wal`, 'wal');
    expect(() =>
      withDatabaseSnapshot(
        database,
        () => {
          throw new Error('read failed');
        },
        parent,
      ),
    ).toThrow('read failed');
    expect(readdirSync(parent)).toEqual(['database.sqlite', 'database.sqlite-wal']);
    rmSync(parent, { recursive: true, force: true });
  });

  it('selects only named items and reports every omitted item', async () => {
    const { selectItems } = await import('../acceptance/item-selection.mjs');
    expect(selectItems([{ name: 'screens' }, { name: 'empty-state' }], ['screens'])).toEqual({
      selected: [{ name: 'screens' }],
      leftOut: [{ name: 'empty-state', status: 'NOT RUN', detail: 'not selected by --only' }],
    });
  });

  it('judges all entries and rejects a reply missing an id verdict', async () => {
    const { judgeGroundedAnswers } = await import('../acceptance/grounding-judge.mjs');
    const entries = [
      { id: 'one', question: 'Q1', answer: 'A1', sources: [{ title: 'T1', body: 'B1' }] },
      { id: 'two', question: 'Q2', answer: 'A2', sources: [{ title: 'T2', body: 'B2' }] },
    ];
    const prompt = await judgeGroundedAnswers(entries, async (value: string) => {
      expect(value).toContain('B1');
      expect(value).toContain('B2');
      return JSON.stringify([
        { id: 'one', consistent: true, reason: 'supported' },
        { id: 'two', consistent: true, reason: 'supported' },
      ]);
    });
    expect(prompt).toEqual([
      { id: 'one', consistent: true, reason: 'supported' },
      { id: 'two', consistent: true, reason: 'supported' },
    ]);
    await expect(
      judgeGroundedAnswers(entries, async () => JSON.stringify([{ id: 'one', consistent: true, reason: 'only one' }])),
    ).rejects.toThrow();
  });
});
