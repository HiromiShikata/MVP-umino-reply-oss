import type { SqlClient } from '../SqlClient';

export interface PublishedKnowledgeDocument {
  readonly id: string;
  readonly title: string;
  readonly body: string;
}

export const d1PublishedKnowledgeRepository = (sql: SqlClient) => ({
  async listPublished(tenantId: string): Promise<PublishedKnowledgeDocument[]> {
    return sql.all<PublishedKnowledgeDocument>(
      "SELECT d.id, d.title, d.body FROM knowledge_documents d LEFT JOIN knowledge_document_audiences a ON a.knowledge_document_id = d.id WHERE d.tenant_id = ? AND d.status = 'published' AND (a.answer_audience IS NULL OR a.answer_audience = 'everyone') ORDER BY d.id",
      [tenantId],
    );
  },
});
