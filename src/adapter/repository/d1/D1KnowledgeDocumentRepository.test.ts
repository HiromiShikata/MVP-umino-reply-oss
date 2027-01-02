import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { nodeSqliteClient } from '../sqlite/NodeSqliteClient';
import { d1KnowledgeDocumentRepository } from './D1KnowledgeDocumentRepository';
import { d1PublishedKnowledgeRepository } from './D1PublishedKnowledgeRepository';

const MIGRATIONS_PATH = resolve(process.cwd(), 'migrations');

const createDatabase = (): DatabaseSync => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  for (const name of readdirSync(MIGRATIONS_PATH)
    .filter((n) => n.endsWith('.sql'))
    .sort()) {
    db.exec(readFileSync(resolve(MIGRATIONS_PATH, name), 'utf8'));
  }
  db.exec(
    `INSERT INTO tenants (id, name, status, created_at) VALUES ('tenant-sample', 'Sample', 'active', '2026-12-28T00:00:00.000Z');`,
  );
  db.exec(`
    INSERT INTO knowledge_documents (id, tenant_id, organization_id, title, body, source_url, status, updated_at, answer_audience) VALUES
      ('doc-everyone', 'tenant-sample', NULL, '公開', 'body', NULL, 'published', '2026-12-28T00:00:00.000Z', 'everyone'),
      ('doc-limited', 'tenant-sample', NULL, '限定', 'secret', NULL, 'published', '2026-12-28T00:00:00.000Z', 'industries'),
      ('doc-draft', 'tenant-sample', NULL, '下書き', 'draft', NULL, 'draft', '2026-12-28T00:00:00.000Z', 'everyone');
  `);
  return db;
};

describe('published knowledge read paths exclude limited documents', () => {
  it.each([
    [
      'd1KnowledgeDocumentRepository.listPublished (web answer path)',
      (db: DatabaseSync) =>
        d1KnowledgeDocumentRepository(nodeSqliteClient(db))
          .listPublished('tenant-sample')
          .then((rows) => rows.map((r) => r.id)),
    ],
    [
      'd1PublishedKnowledgeRepository.listPublished (phone path default)',
      (db: DatabaseSync) =>
        d1PublishedKnowledgeRepository(nodeSqliteClient(db))
          .listPublished('tenant-sample')
          .then((rows) => rows.map((r) => r.id)),
    ],
  ])('%s returns only published everyone documents', async (_label, read) => {
    const db = createDatabase();
    expect(await read(db)).toEqual(['doc-everyone']);
    db.close();
  });

  it('the default audience of existing documents is everyone', () => {
    const db = createDatabase();
    const row = db.prepare("SELECT answer_audience FROM knowledge_documents WHERE id = 'doc-draft'").get() as {
      answer_audience: string;
    };
    expect(row.answer_audience).toBe('everyone');
    db.close();
  });
});
