import { type ChangeEvent, useRef } from 'react';
import { Link } from 'react-router';
import { Check, FileText, Globe, Plus, Search, Upload } from '@/shared/presentation/LucideIcons';
import type { KnowledgeDocumentSummary } from '../../../../../src/contract/v1/dto';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Input } from '../../../components/ui/Input';
import { ScreenState } from '../../../shared/presentation/ScreenState';
import type { KnowledgeStatusFilter, KnowledgeTab } from '../../domain/KnowledgeStatusFilter';
import { KNOWLEDGE_UPLOAD_ACCEPT } from '../../domain/KnowledgeUploadFile';

const sourceLabel = (sourceUrl: string | null): string => {
  if (sourceUrl === null) {
    return '出典なし';
  }
  return new URL(sourceUrl).hostname;
};

const formatMonthDay = (isoDate: string): string => isoDate.slice(5, 10).replace('-', '/');

const STATUS_CHIP_STYLE = {
  published: { backgroundColor: '#E7F4EA', color: '#1F6B36' },
  draft: { backgroundColor: '#EAF1FA', color: '#1F4675' },
} as const;

const StatusChip = ({ status }: { readonly status: KnowledgeDocumentSummary['status'] }) =>
  status === 'published' ? (
    <span
      style={STATUS_CHIP_STYLE.published}
      className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-[15px] font-bold whitespace-nowrap"
    >
      <Check aria-hidden="true" className="size-4" />
      公開中
    </span>
  ) : (
    <span
      style={STATUS_CHIP_STYLE.draft}
      className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-[15px] font-bold whitespace-nowrap"
    >
      <FileText aria-hidden="true" className="size-4" />
      下書き
    </span>
  );

export const KnowledgeDocumentListView = ({
  tabs,
  activeFilter,
  documents,
  totalCount,
  query,
  onQueryChange,
  filterHref,
  loading,
  onFilesSelected,
}: {
  readonly tabs: readonly KnowledgeTab[];
  readonly activeFilter: KnowledgeStatusFilter;
  readonly documents: readonly KnowledgeDocumentSummary[];
  readonly totalCount: number;
  readonly query: string;
  readonly onQueryChange: (query: string) => void;
  readonly filterHref: (filter: KnowledgeStatusFilter) => string;
  readonly loading: boolean;
  readonly onFilesSelected: (files: readonly File[]) => void;
}) => {
  const fileInput = useRef<HTMLInputElement>(null);
  const handleFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length > 0) {
      onFilesSelected(files);
    }
  };
  return (
    <div className="flex max-w-[1040px] flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold max-sm:text-[22px]">回答情報</h1>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-surface px-4 font-bold whitespace-nowrap text-text"
          >
            <Upload aria-hidden="true" className="size-5" />
            アップロード
          </button>
          <input
            ref={fileInput}
            type="file"
            multiple
            accept={KNOWLEDGE_UPLOAD_ACCEPT}
            aria-label="回答情報のファイル"
            className="hidden"
            onChange={handleFiles}
          />
          <Link
            to="/knowledge/new"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 font-bold whitespace-nowrap text-on-primary"
          >
            <Plus aria-hidden="true" className="size-5" />
            <span>追加</span>
          </Link>
        </div>
      </header>
      <nav aria-label="状態" className="flex gap-7 border-b border-line">
        {tabs.map((tab) => {
          const active = tab.filter === activeFilter;
          return (
            <Link
              key={tab.filter}
              to={filterHref(tab.filter)}
              aria-current={active ? 'page' : undefined}
              className={`-mb-px flex min-w-24 flex-col items-center border-b-[3px] px-1 pt-1 pb-2 leading-snug whitespace-nowrap max-sm:min-w-20 max-sm:text-[13px] ${
                active ? 'border-primary font-bold text-text' : 'border-transparent text-muted'
              }`}
            >
              <span className="text-[15px]">{tab.label}</span>
              {tab.count === null ? null : <b className="text-xl max-sm:text-[18px]">{tab.count}</b>}
            </Link>
          );
        })}
      </nav>
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted"
        />
        <Input
          type="search"
          aria-label="題名・本文を検索"
          value={query}
          placeholder="題名・本文を検索"
          className="h-12 rounded-lg border-line pl-11 text-base"
          onChange={(event) => onQueryChange(event.target.value)}
        />
      </div>
      {loading ? (
        <ScreenState kind="loading" />
      ) : documents.length === 0 ? (
        <EmptyState
          icon={<FileText aria-hidden="true" className="size-8" />}
          title={totalCount === 0 ? '回答情報はまだありません。' : '該当する回答情報はありません'}
        />
      ) : (
        <ul className="m-0 flex list-none flex-col rounded-xl border border-line bg-surface p-0">
          {documents.map((document) => (
            <li key={document.id} className="border-t border-line first:border-t-0">
              <Link
                to={`/knowledge/${document.id}`}
                className="flex min-h-11 items-center justify-between gap-3 px-4 py-3.5 text-text hover:bg-soft max-sm:px-3 max-sm:py-2.5"
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-bold leading-normal break-words">{document.title}</span>
                  <span className="flex flex-wrap items-center gap-x-3 text-[15px] text-muted max-sm:text-sm">
                    <span className="inline-flex items-center gap-1.5">
                      <Globe aria-hidden="true" className="size-4" />
                      {sourceLabel(document.sourceUrl)}
                    </span>
                    <span className="whitespace-nowrap">更新 {formatMonthDay(document.updatedAt)}</span>
                  </span>
                </span>
                <StatusChip status={document.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
