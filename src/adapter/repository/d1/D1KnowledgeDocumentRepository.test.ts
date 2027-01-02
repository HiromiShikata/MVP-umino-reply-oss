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
    INSERT INTO knowledge_documents (id, tenant_id, organization_id, title, body, source_url, status, updated_at) VALUES
      ('doc-everyone', 'tenant-sample', NULL, '公開', 'body', NULL, 'published', '2026-12-28T00:00:00.000Z'),
      ('doc-limited-company', 'tenant-sample', NULL, '限定会社', 'secret-company', NULL, 'published', '2026-12-28T00:00:00.000Z'),
      ('doc-limited-industry', 'tenant-sample', NULL, '限定業種', 'secret-industry', NULL, 'published', '2026-12-28T00:00:00.000Z'),
      ('doc-draft', 'tenant-sample', NULL, '下書き', 'draft', NULL, 'draft', '2026-12-28T00:00:00.000Z');
    INSERT INTO knowledge_document_audiences (knowledge_document_id, tenant_id, answer_audience, answers_to_claimed_industry) VALUES
      ('doc-everyone', 'tenant-sample', 'everyone', 0),
      ('doc-limited-company', 'tenant-sample', 'caller_companies', 0),
      ('doc-limited-industry', 'tenant-sample', 'industries', 0),
      ('doc-draft', 'tenant-sample', 'everyone', 0);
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
    const row = db
      .prepare("SELECT answer_audience FROM knowledge_document_audiences WHERE knowledge_document_id = 'doc-draft'")
      .get() as {
      answer_audience: string;
    };
    expect(row.answer_audience).toBe('everyone');
    db.close();
  });

  it('persists and reads the audience columns for both limited audience kinds', () => {
    const db = createDatabase();
    db.exec(
      "INSERT INTO caller_companies (id, tenant_id, name, industry_id, updated_at) VALUES ('company-a', 'tenant-sample', 'Blue Comet', NULL, '2026-12-28T00:00:00.000Z')",
    );
    db.exec(
      "INSERT INTO knowledge_document_caller_companies (knowledge_document_id, caller_company_id, tenant_id) VALUES ('doc-limited-company', 'company-a', 'tenant-sample')",
    );
    db.exec("INSERT INTO industries (id, tenant_id, name) VALUES ('industry-a', 'tenant-sample', 'Fictional Retail')");
    db.exec(
      "INSERT INTO knowledge_document_industries (knowledge_document_id, industry_id, tenant_id) VALUES ('doc-limited-industry', 'industry-a', 'tenant-sample')",
    );
    db.exec(
      "UPDATE knowledge_document_audiences SET answers_to_claimed_industry = 1 WHERE knowledge_document_id = 'doc-limited-industry'",
    );
    const rows = db
      .prepare(
        "SELECT knowledge_document_id AS id, answer_audience FROM knowledge_document_audiences WHERE knowledge_document_id IN ('doc-limited-company', 'doc-limited-industry') ORDER BY knowledge_document_id",
      )
      .all() as { id: string; answer_audience: string }[];
    expect(rows).toEqual([
      { id: 'doc-limited-company', answer_audience: 'caller_companies' },
      { id: 'doc-limited-industry', answer_audience: 'industries' },
    ]);
    expect(
      db
        .prepare(
          "SELECT answers_to_claimed_industry FROM knowledge_document_audiences WHERE knowledge_document_id = 'doc-limited-industry'",
        )
        .get(),
    ).toMatchObject({ answers_to_claimed_industry: 1 });
    db.close();
  });
});
