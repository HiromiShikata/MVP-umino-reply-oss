import type { KnowledgeDocument } from '../../../domain/entity/knowledge-document/KnowledgeDocument';
import type { KnowledgeDocumentRepository } from '../../../domain/usecase/adapter-interface/repository/KnowledgeDocumentRepository';
import type { SqlClient } from '../SqlClient';

interface KnowledgeDocumentRow {
  id: string;
  tenant_id: string;
  organization_id: string | null;
  title: string;
  body: string;
  source_url: string | null;
  status: 'draft' | 'published';
  updated_at: string;
}

const toDocument = (row: KnowledgeDocumentRow): KnowledgeDocument => ({
  id: row.id,
  tenantId: row.tenant_id,
  organizationId: row.organization_id,
  title: row.title,
  body: row.body,
  sourceUrl: row.source_url,
  status: row.status,
  updatedAt: row.updated_at,
});

const SELECT_COLUMNS = 'id, tenant_id, organization_id, title, body, source_url, status, updated_at';

export const d1KnowledgeDocumentRepository = (sql: SqlClient): KnowledgeDocumentRepository => ({
  async listByTenant(tenantId) {
    const rows = await sql.all<KnowledgeDocumentRow>(
      `SELECT ${SELECT_COLUMNS} FROM knowledge_documents WHERE tenant_id = ? ORDER BY updated_at DESC, id`,
      [tenantId],
    );
    return rows.map(toDocument);
  },
  async listPublished(tenantId) {
    const rows = await sql.all<KnowledgeDocumentRow>(
      `SELECT ${SELECT_COLUMNS} FROM knowledge_documents WHERE tenant_id = ? AND status = 'published' AND answer_audience = 'everyone' ORDER BY id`,
      [tenantId],
    );
    return rows.map(toDocument);
  },
  async findById(tenantId, knowledgeDocumentId) {
    const row = await sql.first<KnowledgeDocumentRow>(
      `SELECT ${SELECT_COLUMNS} FROM knowledge_documents WHERE tenant_id = ? AND id = ?`,
      [tenantId, knowledgeDocumentId],
    );
    return row === null ? null : toDocument(row);
  },
  async save(document) {
    await sql.run(
      `INSERT INTO knowledge_documents (id, tenant_id, organization_id, title, body, source_url, status, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET
         organization_id = excluded.organization_id,
         title = excluded.title,
         body = excluded.body,
         source_url = excluded.source_url,
         status = excluded.status,
         updated_at = excluded.updated_at`,
      [
        document.id,
        document.tenantId,
        document.organizationId,
        document.title,
        document.body,
        document.sourceUrl,
        document.status,
        document.updatedAt,
      ],
    );
  },
});
