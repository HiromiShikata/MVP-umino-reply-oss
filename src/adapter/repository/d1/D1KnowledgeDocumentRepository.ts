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
  answer_audience: string;
  answers_to_claimed_industry: number;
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
  answerAudience:
    row.answer_audience === 'caller_companies'
      ? { kind: 'caller_companies', callerCompanyIds: [] }
      : row.answer_audience === 'industries'
        ? { kind: 'industries', industryIds: [], answersToClaimedIndustry: row.answers_to_claimed_industry === 1 }
        : { kind: 'everyone' },
});

const SELECT_COLUMNS =
  'id, tenant_id, organization_id, title, body, source_url, status, updated_at, answer_audience, answers_to_claimed_industry';

export const d1KnowledgeDocumentRepository = (sql: SqlClient): KnowledgeDocumentRepository => ({
  async listByTenant(tenantId) {
    const rows = await sql.all<KnowledgeDocumentRow>(
      `SELECT ${SELECT_COLUMNS} FROM knowledge_documents WHERE tenant_id = ? ORDER BY updated_at DESC, id`,
      [tenantId],
    );
    return Promise.all(
      rows.map(async (row) => {
        const document = toDocument(row);
        const audience = document.answerAudience ?? { kind: 'everyone' as const };
        if (audience.kind === 'caller_companies')
          return {
            ...document,
            answerAudience: {
              kind: 'caller_companies' as const,
              callerCompanyIds: (
                await sql.all<{ caller_company_id: string }>(
                  'SELECT caller_company_id FROM knowledge_document_caller_companies WHERE knowledge_document_id = ?',
                  [row.id],
                )
              ).map((r) => r.caller_company_id),
            },
          };
        if (audience.kind === 'industries')
          return {
            ...document,
            answerAudience: {
              kind: 'industries' as const,
              industryIds: (
                await sql.all<{ industry_id: string }>(
                  'SELECT industry_id FROM knowledge_document_industries WHERE knowledge_document_id = ?',
                  [row.id],
                )
              ).map((r) => r.industry_id),
              answersToClaimedIndustry: row.answers_to_claimed_industry === 1,
            },
          };
        return document;
      }),
    );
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
    if (row === null) return null;
    const document = toDocument(row);
    const audience = document.answerAudience ?? { kind: 'everyone' as const };
    if (audience.kind === 'caller_companies')
      return {
        ...document,
        answerAudience: {
          kind: 'caller_companies' as const,
          callerCompanyIds: (
            await sql.all<{ caller_company_id: string }>(
              'SELECT caller_company_id FROM knowledge_document_caller_companies WHERE knowledge_document_id = ?',
              [row.id],
            )
          ).map((r) => r.caller_company_id),
        },
      };
    if (audience.kind === 'industries')
      return {
        ...document,
        answerAudience: {
          kind: 'industries' as const,
          industryIds: (
            await sql.all<{ industry_id: string }>(
              'SELECT industry_id FROM knowledge_document_industries WHERE knowledge_document_id = ?',
              [row.id],
            )
          ).map((r) => r.industry_id),
          answersToClaimedIndustry: row.answers_to_claimed_industry === 1,
        },
      };
    return document;
  },
  async save(document) {
    const audience = document.answerAudience ?? { kind: 'everyone' as const };
    await sql.run(
      `INSERT INTO knowledge_documents (id, tenant_id, organization_id, title, body, source_url, status, updated_at, answer_audience, answers_to_claimed_industry)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET
         organization_id = excluded.organization_id,
         title = excluded.title,
         body = excluded.body,
         source_url = excluded.source_url,
         status = excluded.status,
         answer_audience = excluded.answer_audience,
         answers_to_claimed_industry = excluded.answers_to_claimed_industry,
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
        audience.kind,
        audience.kind === 'industries' && audience.answersToClaimedIndustry ? 1 : 0,
      ],
    );
    await sql.run('DELETE FROM knowledge_document_caller_companies WHERE knowledge_document_id = ?', [document.id]);
    await sql.run('DELETE FROM knowledge_document_industries WHERE knowledge_document_id = ?', [document.id]);
    if (audience.kind === 'caller_companies') {
      for (const id of audience.callerCompanyIds)
        await sql.run(
          'INSERT INTO knowledge_document_caller_companies (knowledge_document_id, caller_company_id, tenant_id) VALUES (?, ?, ?)',
          [document.id, id, document.tenantId],
        );
    }
    if (audience.kind === 'industries') {
      for (const id of audience.industryIds)
        await sql.run(
          'INSERT INTO knowledge_document_industries (knowledge_document_id, industry_id, tenant_id, answers_to_claimed_industry) VALUES (?, ?, ?, ?)',
          [document.id, id, document.tenantId, audience.answersToClaimedIndustry ? 1 : 0],
        );
    }
  },
});
