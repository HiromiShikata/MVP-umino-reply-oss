import { useCallback, useEffect, useState } from 'react';
import type {
  CallerCompanyListResponse,
  IndustryListResponse,
  KnowledgeDocumentSummary,
  OrganizationListResponse,
  OrganizationSummary,
} from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';
import type { LoadState } from '../../../shared/api/loadState';
import type { KnowledgeDocumentDraft } from '../../domain/KnowledgeDocumentDraft';
import { requestFromDraft } from '../../domain/KnowledgeDocumentDraft';

export const useKnowledgeDocument = (
  tenantId: string,
  knowledgeDocumentId: string | null,
): LoadState<KnowledgeDocumentSummary | null> => {
  const [state, setState] = useState<LoadState<KnowledgeDocumentSummary | null>>(
    knowledgeDocumentId === null ? { kind: 'loaded', value: null } : { kind: 'loading' },
  );
  useEffect(() => {
    if (knowledgeDocumentId === null) {
      setState({ kind: 'loaded', value: null });
      return;
    }
    let active = true;
    setState({ kind: 'loading' });
    void apiRequest<KnowledgeDocumentSummary>(
      'GET',
      `/tenants/${tenantId}/knowledge-documents/${knowledgeDocumentId}`,
    ).then((result) => {
      if (!active) {
        return;
      }
      setState(result.ok ? { kind: 'loaded', value: result.data } : { kind: 'failed', message: result.message });
    });
    return () => {
      active = false;
    };
  }, [tenantId, knowledgeDocumentId]);
  return state;
};

export const useOrganizationOptions = (tenantId: string): LoadState<readonly OrganizationSummary[]> => {
  const [state, setState] = useState<LoadState<readonly OrganizationSummary[]>>({ kind: 'loading' });
  useEffect(() => {
    let active = true;
    void apiRequest<OrganizationListResponse>('GET', `/tenants/${tenantId}/organizations`).then((result) => {
      if (!active) {
        return;
      }
      setState(
        result.ok ? { kind: 'loaded', value: result.data.organizations } : { kind: 'failed', message: result.message },
      );
    });
    return () => {
      active = false;
    };
  }, [tenantId]);
  return state;
};

export const useAnswerAudienceOptions = (tenantId: string, enabled = true) => {
  const [state, setState] = useState<
    LoadState<{
      companies: CallerCompanyListResponse['callerCompanies'];
      industries: IndustryListResponse['industries'];
    }>
  >({ kind: 'loading' });
  useEffect(() => {
    if (!enabled) {
      setState({ kind: 'loaded', value: { companies: [], industries: [] } });
      return;
    }
    let active = true;
    void Promise.all([
      apiRequest<CallerCompanyListResponse>('GET', `/tenants/${tenantId}/caller-companies`),
      apiRequest<IndustryListResponse>('GET', `/tenants/${tenantId}/industries`),
    ]).then(([companies, industries]) => {
      if (!active) return;
      if (!companies.ok) setState({ kind: 'failed', message: companies.message });
      else if (!industries.ok) setState({ kind: 'failed', message: industries.message });
      else
        setState({
          kind: 'loaded',
          value: { companies: companies.data.callerCompanies, industries: industries.data.industries },
        });
    });
    return () => {
      active = false;
    };
  }, [tenantId, enabled]);
  return state;
};

export type SaveState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'saving' }
  | { readonly kind: 'failed'; readonly message: string }
  | { readonly kind: 'saved'; readonly document: KnowledgeDocumentSummary };

export const useKnowledgeDocumentSave = (tenantId: string) => {
  const [state, setState] = useState<SaveState>({ kind: 'idle' });
  const save = useCallback(
    async (knowledgeDocumentId: string | null, draft: KnowledgeDocumentDraft) => {
      setState({ kind: 'saving' });
      const body = requestFromDraft(draft);
      const result =
        knowledgeDocumentId === null
          ? await apiRequest<KnowledgeDocumentSummary>('POST', `/tenants/${tenantId}/knowledge-documents`, body)
          : await apiRequest<KnowledgeDocumentSummary>(
              'PUT',
              `/tenants/${tenantId}/knowledge-documents/${knowledgeDocumentId}`,
              body,
            );
      setState(result.ok ? { kind: 'saved', document: result.data } : { kind: 'failed', message: result.message });
    },
    [tenantId],
  );
  const setStatus = useCallback(
    async (knowledgeDocumentId: string, published: boolean) => {
      setState({ kind: 'saving' });
      const action = published ? 'publish' : 'unpublish';
      const result = await apiRequest<KnowledgeDocumentSummary>(
        'POST',
        `/tenants/${tenantId}/knowledge-documents/${knowledgeDocumentId}/${action}`,
      );
      setState(result.ok ? { kind: 'saved', document: result.data } : { kind: 'failed', message: result.message });
    },
    [tenantId],
  );
  return { state, save, setStatus };
};
