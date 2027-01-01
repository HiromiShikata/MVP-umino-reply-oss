import { useEffect, useState } from 'react';
import type { DirectoryImportResponse, DirectoryImportSummary } from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';
export const useOrganizationImport = (tenantId: string | null) => {
  const [history, setHistory] = useState<readonly DirectoryImportSummary[]>([]);
  const [result, setResult] = useState<DirectoryImportResponse | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [status, setStatus] = useState(0);
  useEffect(() => {
    if (!tenantId) return;
    void apiRequest<{ imports: readonly DirectoryImportSummary[] }>(
      'GET',
      `/tenants/${tenantId}/directory-imports`,
    ).then((response) => {
      if (response.ok) setHistory(response.data.imports.filter((entry) => entry.kind !== 'users'));
    });
  }, [tenantId]);
  const submit = async (csvText: string, action: 'validate' | 'apply') => {
    if (!tenantId) return;
    const response = await apiRequest<DirectoryImportResponse>(
      'POST',
      `/tenants/${tenantId}/directory-imports/organizations/${action}`,
      { csvText },
    );
    if (response.ok) setResult(response.data);
    else {
      setMessage(response.message);
      setStatus(response.status);
    }
  };
  return { history, result, message, status, submit };
};
