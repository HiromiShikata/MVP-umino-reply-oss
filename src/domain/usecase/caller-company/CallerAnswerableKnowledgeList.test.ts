import { describe, expect, it } from 'vitest';
import { callerAnswerableKnowledgeList } from './CallerAnswerableKnowledgeList';

const documents = [
  { id: 'doc-everyone', tenantId: 'tenant-a', title: 'General', body: 'general', status: 'published' as const },
  { id: 'doc-draft', tenantId: 'tenant-a', title: 'Draft', body: 'draft', status: 'draft' as const },
  { id: 'doc-other', tenantId: 'tenant-b', title: 'Other', body: 'other', status: 'published' as const },
];

describe('callerAnswerableKnowledgeList', () => {
  it('normalizes the caller number, applies the audience scope, and returns published summaries only', async () => {
    const calls: string[] = [];
    const result = await callerAnswerableKnowledgeList({
      knowledgeDocumentRepository: {
        listPublished: async (tenantId: string) => {
          calls.push(tenantId);
          return documents;
        },
      },
      callerAnswerScope: ({ callerPhoneNumber }: { callerPhoneNumber: string | null }) => {
        expect(callerPhoneNumber).toBe('+81312340000');
        return documents.filter((document) => document.status === 'published' && document.tenantId === 'tenant-a');
      },
    })({ tenantId: 'tenant-a', callerPhoneNumber: '03-1234-0000', claimedIndustryId: null });

    expect(calls).toEqual(['tenant-a']);
    expect(result).toEqual([{ id: 'doc-everyone', title: 'General', body: 'general' }]);
  });
});
