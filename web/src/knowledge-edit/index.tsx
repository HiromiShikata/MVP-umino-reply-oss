import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { ChevronLeft } from '@/shared/presentation/LucideIcons';
import type { OrganizationSummary } from '../../../src/contract/v1/dto';
import { PageHeader } from '../components/ui/PageHeader';
import { ScreenState } from '../shared/presentation/ScreenState';
import { useCurrentSession } from '../shell/adapter/repository/useCurrentSession';
import { KnowledgeDocumentForm } from './adapter/presentation/KnowledgeDocumentForm';
import {
  useAnswerAudienceOptions,
  useKnowledgeDocument,
  useKnowledgeDocumentSave,
  useOrganizationOptions,
} from './adapter/repository/useKnowledgeDocumentEdit';
import {
  draftFromDocument,
  EMPTY_KNOWLEDGE_DOCUMENT_DRAFT,
  type KnowledgeDocumentDraft,
} from './domain/KnowledgeDocumentDraft';

export const KnowledgeEditPage = ({
  phoneReceptionReleased = false,
}: {
  readonly phoneReceptionReleased?: boolean;
}) => {
  const session = useCurrentSession();
  if (session.kind === 'signedOut') {
    return <Navigate to="/login" replace />;
  }
  if (session.kind === 'loading') {
    return null;
  }
  return (
    <KnowledgeEditContainer tenantId={session.user.tenantId ?? ''} phoneReceptionReleased={phoneReceptionReleased} />
  );
};

const KnowledgeEditContainer = ({
  tenantId,
  phoneReceptionReleased,
}: {
  readonly tenantId: string;
  readonly phoneReceptionReleased: boolean;
}) => {
  const { knowledgeDocumentId } = useParams();
  const requestedId = knowledgeDocumentId === undefined || knowledgeDocumentId === 'new' ? null : knowledgeDocumentId;
  const document = useKnowledgeDocument(tenantId, requestedId);
  const organizations = useOrganizationOptions(tenantId);
  const audienceOptions = useAnswerAudienceOptions(tenantId, phoneReceptionReleased);
  if (document.kind === 'failed' || organizations.kind === 'failed' || audienceOptions.kind === 'failed') {
    const failure =
      document.kind === 'failed'
        ? { status: document.status ?? 500, message: document.message }
        : organizations.kind === 'failed'
          ? { status: organizations.status ?? 500, message: organizations.message }
          : audienceOptions.kind === 'failed'
            ? { status: audienceOptions.status ?? 500, message: audienceOptions.message }
            : { status: 500, message: '' };
    return (
      <ScreenState
        kind="failure"
        failure={failure}
        onReload={() => window.location.reload()}
        onBack={() => window.history.back()}
      />
    );
  }
  if (document.kind === 'loading' || organizations.kind === 'loading' || audienceOptions.kind === 'loading') {
    return <ScreenState kind="loading" />;
  }
  return (
    <KnowledgeEditLoaded
      key={document.value?.id ?? 'new'}
      tenantId={tenantId}
      knowledgeDocumentId={requestedId}
      initialDraft={document.value === null ? EMPTY_KNOWLEDGE_DOCUMENT_DRAFT : draftFromDocument(document.value)}
      published={document.value?.status === 'published'}
      organizations={organizations.value}
      companies={audienceOptions.value.companies}
      industries={audienceOptions.value.industries}
      phoneReceptionReleased={phoneReceptionReleased}
    />
  );
};

const KnowledgeEditLoaded = ({
  tenantId,
  knowledgeDocumentId,
  initialDraft,
  published,
  organizations,
  companies,
  industries,
  phoneReceptionReleased,
}: {
  readonly tenantId: string;
  readonly knowledgeDocumentId: string | null;
  readonly initialDraft: KnowledgeDocumentDraft;
  readonly published: boolean;
  readonly organizations: readonly OrganizationSummary[];
  readonly companies: readonly import('../../../src/contract/v1/dto').CallerCompanySummary[];
  readonly industries: readonly import('../../../src/contract/v1/dto').IndustrySummary[];
  readonly phoneReceptionReleased: boolean;
}) => {
  const navigate = useNavigate();
  const [draft, setDraft] = useState(initialDraft);
  const [isPublished, setIsPublished] = useState(published);
  const { state, save, setStatus } = useKnowledgeDocumentSave(tenantId);
  const message =
    state.kind === 'failed'
      ? { tone: 'error' as const, text: state.message }
      : state.kind === 'saved'
        ? { tone: 'success' as const, text: '保存しました。' }
        : null;
  const savedId = state.kind === 'saved' ? state.document.id : null;
  useEffect(() => {
    if (knowledgeDocumentId === null && savedId !== null) {
      navigate(`/knowledge/${savedId}`, { replace: true });
    }
  }, [knowledgeDocumentId, savedId, navigate]);
  return (
    <div className="flex max-w-[1040px] flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link to="/knowledge" className="inline-flex w-fit items-center gap-1 text-[15px] font-bold text-primary">
          <ChevronLeft aria-hidden="true" className="size-5" />
          回答情報
        </Link>
        <PageHeader title={knowledgeDocumentId === null ? '回答情報の追加' : '回答情報の編集'} />
      </div>
      <KnowledgeDocumentForm
        draft={draft}
        onDraftChange={setDraft}
        organizations={organizations}
        isNew={knowledgeDocumentId === null}
        published={isPublished}
        saving={state.kind === 'saving'}
        message={message}
        onSave={() => void save(knowledgeDocumentId, draft)}
        onPublishedChange={(next) => {
          if (knowledgeDocumentId === null) {
            return;
          }
          setIsPublished(next);
          void setStatus(knowledgeDocumentId, next);
        }}
        companies={companies}
        industries={industries}
        phoneReceptionReleased={phoneReceptionReleased}
      />
    </div>
  );
};
