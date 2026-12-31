import { useCallback, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { Alert, AlertDescription } from '../components/ui/Alert';
import { ScreenState } from '../shared/presentation/ScreenState';
import { useCurrentSession } from '../shell/adapter/repository/useCurrentSession';
import { KnowledgeDocumentListView } from './adapter/presentation/KnowledgeDocumentListView';
import { useKnowledgeDocumentList } from './adapter/repository/useKnowledgeDocumentList';
import { useKnowledgeDocumentUpload } from './adapter/repository/useKnowledgeDocumentUpload';
import {
  countKnowledgeTabs,
  filterKnowledgeDocuments,
  type KnowledgeStatusFilter,
  parseKnowledgeStatusFilter,
} from './domain/KnowledgeStatusFilter';

export const KnowledgePage = () => {
  const session = useCurrentSession();
  const tenantId = session.kind === 'signedIn' ? session.user.tenantId : null;
  const [revision, setRevision] = useState(0);
  const list = useKnowledgeDocumentList(tenantId, revision);
  const onSaved = useCallback(() => setRevision((current) => current + 1), []);
  const upload = useKnowledgeDocumentUpload(tenantId, onSaved);
  const [params, setParams] = useSearchParams();
  const activeFilter = parseKnowledgeStatusFilter(params.get('status'));
  const query = params.get('q') ?? '';

  if (session.kind === 'signedOut') {
    return <Navigate to="/login" replace />;
  }
  if (list.kind === 'failed') {
    return (
      <ScreenState
        kind="failure"
        failure={{ status: list.status, message: list.message }}
        onReload={onSaved}
        onBack={() => window.history.back()}
      />
    );
  }
  const all = list.kind === 'loaded' ? list.documents : null;
  const tabs = countKnowledgeTabs(all);
  const documents = filterKnowledgeDocuments(all ?? [], activeFilter, query);
  const filterHref = (filter: KnowledgeStatusFilter) => {
    const next = new URLSearchParams(params);
    if (filter === 'all') {
      next.delete('status');
    } else {
      next.set('status', filter);
    }
    return `?${next.toString()}`;
  };
  return (
    <>
      {upload.message === null ? null : (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription className="whitespace-pre-line">{upload.message}</AlertDescription>
        </Alert>
      )}
      <KnowledgeDocumentListView
        tabs={tabs}
        activeFilter={activeFilter}
        documents={documents}
        totalCount={all?.length ?? 0}
        query={query}
        filterHref={filterHref}
        loading={list.kind === 'loading'}
        onFilesSelected={(files) => void upload.upload(files)}
        onQueryChange={(value) => {
          const next = new URLSearchParams(params);
          if (value === '') {
            next.delete('q');
          } else {
            next.set('q', value);
          }
          setParams(next, { replace: true });
        }}
      />
    </>
  );
};
