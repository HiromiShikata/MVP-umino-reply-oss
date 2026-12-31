import type { SqlClient } from '../SqlClient';

export interface PublishedKnowledgeDocument {
  readonly id: string;
  readonly title: string;
  readonly body: string;
}

export const d1PublishedKnowledgeRepository = (sql: SqlClient) => ({
  async listPublished(tenantId: string): Promise<PublishedKnowledgeDocument[]> {
    return sql.all<PublishedKnowledgeDocument>(
      "SELECT id, title, body FROM knowledge_documents WHERE tenant_id = ? AND status = 'published' ORDER BY id",
      [tenantId],
    );
  },
});
