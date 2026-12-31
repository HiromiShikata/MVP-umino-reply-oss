export type KnowledgeStatusFilter = 'all' | 'published' | 'draft';

export interface KnowledgeTab {
  readonly filter: KnowledgeStatusFilter;
  readonly label: string;
  readonly count: number | null;
}

export const parseKnowledgeStatusFilter = (value: string | null): KnowledgeStatusFilter =>
  value === 'published' || value === 'draft' ? value : 'all';

export const matchesKnowledgeStatusFilter = (status: 'draft' | 'published', filter: KnowledgeStatusFilter): boolean =>
  filter === 'all' || filter === status;

export const countKnowledgeTabs = (
  documents: readonly { readonly status: 'draft' | 'published' }[] | null,
): readonly KnowledgeTab[] => {
  const countOf = (filter: KnowledgeStatusFilter): number | null =>
    documents === null
      ? null
      : documents.filter((document) => matchesKnowledgeStatusFilter(document.status, filter)).length;
  return [
    { filter: 'all', label: 'すべて', count: countOf('all') },
    { filter: 'published', label: '公開中', count: countOf('published') },
    { filter: 'draft', label: '下書き', count: countOf('draft') },
  ];
};

export const filterKnowledgeDocuments = <
  T extends { readonly status: 'draft' | 'published'; readonly title: string; readonly body: string },
>(
  documents: readonly T[],
  filter: KnowledgeStatusFilter,
  query: string,
): readonly T[] => {
  const needle = query.trim().toLowerCase();
  return documents.filter(
    (document) =>
      matchesKnowledgeStatusFilter(document.status, filter) &&
      (needle === '' || `${document.title}\n${document.body}`.toLowerCase().includes(needle)),
  );
};
