import { useCallback, useEffect, useState } from 'react';
import type {
  DirectoryImportListResponse,
  DirectoryImportSummary,
  DirectoryImportUsersResponse,
} from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';

export type ImportState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'checking' }
  | { readonly kind: 'checked'; readonly result: DirectoryImportUsersResponse }
  | { readonly kind: 'applying' }
  | { readonly kind: 'applied'; readonly result: DirectoryImportUsersResponse }
  | { readonly kind: 'failed'; readonly message: string };

export const useUserImport = (tenantId: string | null) => {
  const [state, setState] = useState<ImportState>({ kind: 'idle' });
  const [history, setHistory] = useState<readonly DirectoryImportSummary[]>([]);
  const loadHistory = useCallback(async () => {
    if (tenantId === null) return;
    const result = await apiRequest<DirectoryImportListResponse>('GET', `/tenants/${tenantId}/directory-imports`);
    if (result.ok) setHistory(result.data.imports.filter((item) => item.kind === 'users'));
  }, [tenantId]);
  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);
  const run = async (apply: boolean, csvText: string) => {
    if (tenantId === null) return;
    setState({ kind: apply ? 'applying' : 'checking' });
    const result = await apiRequest<DirectoryImportUsersResponse>(
      'POST',
      `/tenants/${tenantId}/directory-imports/users/${apply ? 'apply' : 'validate'}`,
      { csvText },
    );
    if (!result.ok) {
      setState({ kind: 'failed', message: result.message });
      return;
    }
    setState(apply ? { kind: 'applied', result: result.data } : { kind: 'checked', result: result.data });
    await loadHistory();
  };
  const validate = (csvText: string) => run(false, csvText);
  const apply = (csvText: string) => run(true, csvText);
  return { state, history, validate, apply, reset: () => setState({ kind: 'idle' }) };
};
