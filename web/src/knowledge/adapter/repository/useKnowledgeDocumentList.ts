import { useEffect, useState } from 'react';
import type { KnowledgeDocumentListResponse, KnowledgeDocumentSummary } from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';

export type KnowledgeDocumentListState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'loaded'; readonly documents: readonly KnowledgeDocumentSummary[] }
  | { readonly kind: 'failed'; readonly message: string; readonly status: number };

export const useKnowledgeDocumentList = (tenantId: string | null, revision = 0): KnowledgeDocumentListState => {
  const [state, setState] = useState<KnowledgeDocumentListState>({ kind: 'loading' });
  useEffect(() => {
    if (tenantId === null) {
      return;
    }
    let active = true;
    void apiRequest<KnowledgeDocumentListResponse>('GET', `/tenants/${tenantId}/knowledge-documents`).then((result) => {
      if (!active) {
        return;
      }
      setState(
        result.ok
          ? { kind: 'loaded', documents: result.data.knowledgeDocuments }
          : { kind: 'failed', message: result.message, status: result.status },
      );
    });
    return () => {
      active = false;
    };
  }, [tenantId, revision]);
  return state;
};
