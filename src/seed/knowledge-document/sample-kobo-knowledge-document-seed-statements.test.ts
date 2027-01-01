import { describe, expect, it } from 'vitest';
import {
  knowledgeDocumentSeedStatements,
  SAMPLE_KOBO_KNOWLEDGE_DOCUMENT_SEEDS,
} from './sample-kobo-knowledge-documents';

describe('knowledgeDocumentSeedStatements', () => {
  it('writes one idempotent published tenant-wide insert per seed document', () => {
    const statements = knowledgeDocumentSeedStatements('tenant-sample-kobo', '2026-12-28T00:00:00.000Z');

    expect(statements).toHaveLength(SAMPLE_KOBO_KNOWLEDGE_DOCUMENT_SEEDS.length);
    for (const statement of statements) {
      expect(statement.startsWith('INSERT OR IGNORE INTO knowledge_documents ')).toBe(true);
      expect(statement).toContain("'tenant-sample-kobo', NULL, ");
      expect(statement).toContain("'published', '2026-12-28T00:00:00.000Z');");
    }
  });

  it('keeps each title verbatim and gives each document a stable id', () => {
    const statements = knowledgeDocumentSeedStatements('tenant-sample-kobo', '2026-12-28T00:00:00.000Z');

    SAMPLE_KOBO_KNOWLEDGE_DOCUMENT_SEEDS.forEach((document, index) => {
      const id = `knowledge-seed-${String(index + 1).padStart(2, '0')}`;
      expect(statements[index]).toContain(`VALUES ('${id}', 'tenant-sample-kobo', NULL, '${document.title}', `);
    });
  });
});
