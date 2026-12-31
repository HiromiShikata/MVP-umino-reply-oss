import type { KnowledgeDocument } from '../../../entity/knowledge-document/KnowledgeDocument';

export interface KnowledgeDocumentRepository {
  listPublished(tenantId: string): Promise<readonly KnowledgeDocument[]>;
  listByTenant(tenantId: string): Promise<KnowledgeDocument[]>;
  findById(tenantId: string, knowledgeDocumentId: string): Promise<KnowledgeDocument | null>;
  save(document: KnowledgeDocument): Promise<void>;
}
