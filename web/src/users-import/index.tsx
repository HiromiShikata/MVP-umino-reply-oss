import { useState } from 'react';
import { Navigate } from 'react-router';
import { useTenantId } from '../users/adapter/repository/useTenantSession';
import { summarizeImportRows } from '../users/domain/CsvUploadErrors';
import { ImportView } from './adapter/presentation/ImportView';
import { useUserImport } from './adapter/repository/useImport';

const TEMPLATE = 'name,email,role,organizations\n';

export const UsersImportPage = () => {
  const { signedOut, tenantId } = useTenantId();
  const importer = useUserImport(tenantId);
  const [csvText, setCsvText] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  if (signedOut) return <Navigate to="/login" replace />;
  const onFile = async (file: File | undefined) => {
    if (file === undefined) return;
    const text = await file.text();
    setFileName(file.name);
    setCsvText(text);
    importer.reset();
    await importer.validate(text);
  };
  const checked = importer.state.kind === 'checked' ? importer.state.result : null;
  const applied = importer.state.kind === 'applied' ? importer.state.result : null;
  const result = applied ?? checked;
  const summary = result === null ? null : summarizeImportRows(result.rows);
  const hasInvalidRows = summary !== null && summary.invalidCount > 0;
  return (
    <ImportView
      fileName={fileName}
      checking={importer.state.kind === 'checking'}
      failedMessage={importer.state.kind === 'failed' ? importer.state.message : null}
      rows={result === null ? null : result.rows}
      validCount={hasInvalidRows ? 0 : (summary?.validCount ?? 0)}
      invalidCount={summary?.invalidCount ?? 0}
      appliedCount={applied === null ? null : applied.rows.filter((row) => row.result === 'invited').length}
      applying={importer.state.kind === 'applying'}
      history={importer.history}
      templateHref={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`}
      backHref="/users"
      onFile={(file) => void onFile(file)}
      onApply={() => csvText !== null && void importer.apply(csvText)}
    />
  );
};
