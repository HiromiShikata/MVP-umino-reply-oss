import { useCallback, useState } from 'react';
import type { KnowledgeDocumentSummary } from '../../../../../src/contract/v1/dto';
import { apiRequest } from '../../../shared/api/apiClient';
import { draftRequestFromTextFile, isAcceptedKnowledgeUploadFileName } from '../../domain/KnowledgeUploadFile';

export const useKnowledgeDocumentUpload = (tenantId: string | null, onSaved: () => void) => {
  const [message, setMessage] = useState<string | null>(null);
  const upload = useCallback(
    async (files: readonly File[]) => {
      if (tenantId === null) {
        return;
      }
      const failures: string[] = [];
      for (const file of files) {
        if (!isAcceptedKnowledgeUploadFileName(file.name)) {
          failures.push(`${file.name}: 登録できるのは .txt と .md のファイルです`);
          continue;
        }
        const draft = draftRequestFromTextFile(file.name, await file.text());
        if (!draft.ok) {
          failures.push(`${file.name}: ${draft.message}`);
          continue;
        }
        const result = await apiRequest<KnowledgeDocumentSummary>(
          'POST',
          `/tenants/${tenantId}/knowledge-documents`,
          draft.request,
        );
        if (!result.ok) {
          failures.push(`${file.name}: ${result.message}`);
        }
      }
      setMessage(failures.length === 0 ? null : failures.join('\n'));
      onSaved();
    },
    [tenantId, onSaved],
  );
  return { upload, message };
};
